import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { sendUsageRecords, sendUsageRecordsOnLeave } from '../../api/usageRecords.api';
import { initializeVisit } from '../../api/visits.api';
import { usageSession } from '../../lib/usageCollector';
import { withVisitLock } from '../../lib/visitBootstrap';
import { visitsEnabled } from '../../lib/visitConfig';
import { useAuthStore } from '../../store/authStore';

const SEND_EVERY_MS = 5000;
const pressable = 'a[href], button, [role="button"], input[type="submit"]';
// 스크롤은 코드가 화면을 움직여도 생기므로, 사람이 직접 낸 신호만 본다.
const movements = ['pointermove', 'pointerdown', 'touchmove', 'wheel', 'keydown'] as const;
let unavailable = false;

async function send(): Promise<void> {
  const items = usageSession.take();
  if (!items.length || unavailable) return;
  try {
    let result = await sendUsageRecords(items);
    if (result === 'cookie-required') {
      await withVisitLock(initializeVisit);
      result = await sendUsageRecords(items);
    }
    // 쿠키를 받고도 없다고 하면 쿠키를 막은 브라우저다. 이용 기록을 원하지 않는 것이므로 그만 보낸다.
    unavailable = result !== 'sent';
  } catch {
    // 이용 기록은 빠져도 되고, 화면은 그대로 움직여야 한다.
  }
}

function recordPress(event: MouseEvent): void {
  const element = event.target instanceof Element ? event.target.closest<HTMLElement>(pressable) : null;
  if (element) usageSession.press({ logName: element.dataset.log, href: element.getAttribute('href') }, window.location.href);
}

/** 화면 이동, 누름, 머문 시간을 한곳에서 받는다. 새 버튼이나 링크도 따로 등록하지 않아도 남는다. */
export default function UsageTracker() {
  const { pathname } = useLocation();
  const isAdmin = useAuthStore(state => state.user?.role === 'ROLE_ADMIN');
  const active = visitsEnabled && !isAdmin && !/^\/admin(\/|$)/.test(pathname);

  useEffect(() => {
    if (active) usageSession.open(pathname, document.visibilityState !== 'hidden');
    else usageSession.stop();
  }, [active, pathname]);

  useEffect(() => {
    if (!active) return undefined;
    const moved = () => usageSession.moved();
    const leave = () => {
      usageSession.hide();
      const items = usageSession.take();
      if (items.length && !unavailable) sendUsageRecordsOnLeave(items);
    };
    // pageshow는 뒤로 가기로 되살아난 화면뿐 아니라 보이지 않는 탭이 처음 열릴 때도 온다.
    const show = () => { if (document.visibilityState !== 'hidden') usageSession.show(); };
    const visibility = () => { if (document.visibilityState === 'hidden') leave(); else show(); };

    const timer = window.setInterval(() => void send(), SEND_EVERY_MS);
    // 누름은 화면이 먼저 처리하고 막더라도(stopPropagation) 남도록 맨 위에서 먼저 받는다.
    document.addEventListener('click', recordPress, { capture: true });
    movements.forEach(name => document.addEventListener(name, moved, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', show);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('click', recordPress, { capture: true });
      movements.forEach(name => document.removeEventListener(name, moved, { capture: true }));
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', show);
    };
  }, [active]);

  return null;
}

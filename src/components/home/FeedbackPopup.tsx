import { useId, useState } from 'react';
import Button from '../common/Button';
import { SUPPORT_EMAIL } from '../../lib/contact';
import { browserStores, closeFeedbackPopup, feedbackPopupVisible, hideFeedbackPopupToday } from '../../lib/feedbackPopup';

// 메인에 띄우는 방문자 의견 창(Figma 108 v1.1 B안). 뒤 화면을 가리지 않는 작은 창이라 초점을 옮기지 않는다.
// 데스크톱은 왼쪽 아래, 모바일은 아래쪽 가로 가득 "AI에게 물어보기" 버튼(bottom 20px, 높이 56px) 위에 둔다.
export default function FeedbackPopup() {
  const titleId = useId();
  const [open, setOpen] = useState(() => { const { local, session } = browserStores(); return feedbackPopupVisible(new Date(), local, session); });
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  if (!open) return null;

  const close = () => { closeFeedbackPopup(browserStores().session); setOpen(false); };
  const hideToday = () => { hideFeedbackPopupToday(new Date(), browserStores().local); setOpen(false); };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopyState('copied');
    } catch { setCopyState('failed'); }
  };

  return <div role="dialog" aria-labelledby={titleId}
    className="fixed inset-x-4 bottom-[88px] z-40 rounded-2xl border border-border-light bg-white p-5 text-brand-ink shadow-xl dark:border-border-dark dark:bg-card-dark dark:text-gray-200 sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[380px] sm:p-6">
    <h2 id={titleId} className="break-keep text-lg font-bold leading-[26px]">포우 브릿지, 써 보니 어떠셨나요?</h2>
    <p className="mt-3 break-keep text-sm leading-[22px] text-gray-600 dark:text-gray-400">불편했던 점이나 있었으면 하는 기능을 메일로 편하게 알려 주세요. 보내 주신 의견은 하나하나 읽고 고쳐 나갈게요.</p>
    <div className="mt-3 flex items-center gap-2 rounded-xl bg-brand-soft py-2 pl-4 pr-2">
      <a href={`mailto:${SUPPORT_EMAIL}`} className="min-w-0 flex-1 break-all text-sm font-medium text-brand-accent underline underline-offset-4">{SUPPORT_EMAIL}</a>
      <Button variant="secondary" onClick={() => void copy()} className="shrink-0">주소 복사</Button>
    </div>
    <p role="status" className="mt-1 text-xs leading-5 text-gray-600 dark:text-gray-400">
      {copyState === 'copied' ? '주소를 복사했어요.' : copyState === 'failed' ? '자동으로 복사하지 못했어요. 위 주소를 선택해 복사해 주세요.' : null}
    </p>
    <div className="mt-3 flex items-center justify-between gap-2">
      <Button variant="secondary" onClick={hideToday}>오늘 하루 보지 않기</Button>
      <Button onClick={close}>닫기</Button>
    </div>
  </div>;
}

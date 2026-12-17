// 메인 의견 창(Figma 108 v1.1 B안)을 띄울지 정한다.
// "닫기"는 이번 방문(탭) 동안, "오늘 하루 보지 않기"는 다음 날 0시(기기 시각)까지 띄우지 않는다.
export const feedbackPopupHideUntilKey = 'pawbridge-feedback-popup-hide-until';
export const feedbackPopupClosedKey = 'pawbridge-feedback-popup-closed';

export type KeyStore = Pick<Storage, 'getItem' | 'setItem'>;

// 저장소를 막은 브라우저에서는 읽기·쓰기가 오류를 낸다. 그때는 창을 띄우고, 닫으면 이번 화면에서만 닫힌다.
function read(store: KeyStore, key: string): string | null {
  try { return store.getItem(key); } catch { return null; }
}
function write(store: KeyStore, key: string, value: string) {
  try { store.setItem(key, value); } catch { /* 저장하지 못해도 화면에서는 닫힌다. */ }
}

export function feedbackPopupVisible(now: Date, local: KeyStore, session: KeyStore): boolean {
  if (read(session, feedbackPopupClosedKey) === '1') return false;
  const hideUntil = Number(read(local, feedbackPopupHideUntilKey));
  return !(Number.isFinite(hideUntil) && hideUntil > now.getTime());
}

export function closeFeedbackPopup(session: KeyStore): void {
  write(session, feedbackPopupClosedKey, '1');
}

export function hideFeedbackPopupToday(now: Date, local: KeyStore): void {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  write(local, feedbackPopupHideUntilKey, String(nextMidnight.getTime()));
}

const unavailable: KeyStore = { getItem: () => null, setItem: () => undefined };

// window.localStorage 자체를 읽을 때 오류를 내는 브라우저도 있다.
export function browserStores(): { local: KeyStore; session: KeyStore } {
  const pick = (name: 'localStorage' | 'sessionStorage') => { try { return window[name]; } catch { return unavailable; } };
  return { local: pick('localStorage'), session: pick('sessionStorage') };
}

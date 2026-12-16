import test from 'node:test';
import assert from 'node:assert/strict';
import { closeFeedbackPopup, feedbackPopupHideUntilKey, feedbackPopupVisible, hideFeedbackPopupToday } from '../src/lib/feedbackPopup.ts';

const store = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
};
const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);

test('메인 의견 창은 닫으면 이번 방문 동안, 오늘 하루 보지 않기면 다음 날 0시까지 안 뜬다', () => {
  const local = store(), session = store();
  assert.equal(feedbackPopupVisible(at(17, 10), local, session), true, '처음 방문');
  closeFeedbackPopup(session);
  assert.equal(feedbackPopupVisible(at(17, 10), local, session), false, '닫은 뒤 같은 방문');
  assert.equal(feedbackPopupVisible(at(17, 10), local, store()), true, '닫은 뒤 새 방문');

  hideFeedbackPopupToday(at(17, 23), local);
  assert.equal(feedbackPopupVisible(at(17, 23, 59), local, store()), false, '오늘 안');
  assert.equal(feedbackPopupVisible(at(18, 0), local, store()), true, '다음 날 0시');

  local.setItem(feedbackPopupHideUntilKey, '깨진 값');
  assert.equal(feedbackPopupVisible(at(17, 10), local, store()), true, '저장값이 숫자가 아님');
  assert.equal(feedbackPopupVisible(at(17, 10), blocked, blocked), true, '저장소를 막은 브라우저');
  assert.doesNotThrow(() => { closeFeedbackPopup(blocked); hideFeedbackPopupToday(at(17, 10), blocked); }, '저장소를 막아도 닫기는 오류 없음');
});

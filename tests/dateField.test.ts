import test from 'node:test';
import assert from 'node:assert/strict';
import { dateProblem, formatDateText, parseDateText } from '../src/lib/dateField.ts';

test('날짜 칸은 저장값을 점으로 나눠 보여 주고, 날짜가 아니면 빈칸으로 둔다', () => {
  assert.equal(formatDateText('2026-12-08'), '2026. 12. 08.');
  for (const value of ['', '2026-02-30', '어제']) assert.equal(formatDateText(value), '', value);
});

test('직접 쓴 날짜는 흔한 모양을 모두 읽고, 다 쓰지 않았거나 없는 날짜는 빈 값으로 본다', () => {
  for (const text of ['2026. 12. 08.', '2026.12.8', '2026-12-08', '2026/12/8', '20261208', ' 2026 12 08 ']) assert.equal(parseDateText(text), '2026-12-08', text);
  for (const text of ['', '2026', '2026. 12', '2026128', '2026. 02. 30.', '2026. 13. 01.', '2026-12-08 오전']) assert.equal(parseDateText(text), '', text);
});

test('보내기 전에 쓰다 만 날짜와 막은 날 뒤의 날짜를 알리고, 빈칸과 맞는 날짜는 넘긴다', () => {
  const max = '2026-12-22';
  assert.equal(dateProblem('발견 일자를', '', true, max), '발견 일자를 확인해 주세요. 2026. 12. 08.처럼 써 주세요.');
  assert.equal(dateProblem('발견 일자를', '2026-12-23', false, max), '발견 일자를 확인해 주세요. 오늘까지의 날짜만 쓸 수 있어요.');
  assert.equal(dateProblem('발견 일자를', max, false, max), '');
  assert.equal(dateProblem('발견 일자를', '', false, max), '');
  assert.equal(dateProblem('공고 종료일을', '2026-12-31', false), '');
  // 쓰다 만 뒤 밖에서 새 값이 들어오면 칸에는 새 값이 보이므로 문제로 보지 않는다.
  assert.equal(dateProblem('발견 일자를', '2026-12-08', true, max), '');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDateText, parseDateText } from '../src/lib/dateField.ts';

test('날짜 칸은 저장값을 점으로 나눠 보여 주고, 날짜가 아니면 빈칸으로 둔다', () => {
  assert.equal(formatDateText('2026-12-08'), '2026. 12. 08.');
  for (const value of ['', '2026-02-30', '어제']) assert.equal(formatDateText(value), '', value);
});

test('직접 쓴 날짜는 흔한 모양을 모두 읽고, 다 쓰지 않았거나 없는 날짜는 빈 값으로 본다', () => {
  for (const text of ['2026. 12. 08.', '2026.12.8', '2026-12-08', '2026/12/8', '20261208', ' 2026 12 08 ']) assert.equal(parseDateText(text), '2026-12-08', text);
  for (const text of ['', '2026', '2026. 12', '2026128', '2026. 02. 30.', '2026. 13. 01.', '2026-12-08 오전']) assert.equal(parseDateText(text), '', text);
});

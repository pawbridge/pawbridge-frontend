import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AxiosError, AxiosHeaders } from 'axios';
import {
  CHATBOT_REQUEST_TIMEOUT_MS,
  CHATBOT_SLOW_NOTICE_AFTER_MS,
  CHATBOT_TIMEOUT_MESSAGE,
  getChatbotErrorMessage,
} from '../src/lib/animalChatbotWait.ts';

const failure = (status: number, data: unknown) => new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
  data, status, statusText: '', headers: {}, config: { headers: new AxiosHeaders() },
});

test('시간 제한에 걸리면 늦어지고 있다는 안내를 보여 준다', () => {
  for (const code of ['ECONNABORTED', 'ETIMEDOUT']) {
    assert.equal(getChatbotErrorMessage(new AxiosError('timeout of 30000ms exceeded', code)), CHATBOT_TIMEOUT_MESSAGE);
  }
});

test('응답이 온 오류는 지금처럼 상태별 안내를 쓴다', () => {
  assert.equal(getChatbotErrorMessage(failure(400, { message: '질문이 너무 깁니다.' })), '질문이 너무 깁니다.');
  assert.equal(getChatbotErrorMessage(failure(429, {})), '질문이 잠시 많습니다. 잠시 후 다시 시도해주세요.');
  assert.equal(getChatbotErrorMessage(failure(502, { message: '내부 오류' })), '서버 응답이 원활하지 않습니다. 잠시 후 다시 시도해주세요.');
  assert.equal(getChatbotErrorMessage(new AxiosError('Network Error', 'ERR_NETWORK')), '답변 요청 중 오류가 발생했습니다.');
  assert.equal(getChatbotErrorMessage(new Error('internal detail')), '답변 요청 중 오류가 발생했습니다.');
});

test('챗봇은 공통 10초보다 길게, Python 에이전트 제한(20초)보다 길게 기다린다', () => {
  assert.ok(CHATBOT_REQUEST_TIMEOUT_MS > 20_000);
  assert.ok(CHATBOT_SLOW_NOTICE_AFTER_MS < CHATBOT_REQUEST_TIMEOUT_MS);
});

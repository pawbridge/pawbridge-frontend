import axios from 'axios';

// 포우 AI(AI 입양 도우미)의 답은 Python 에이전트가 최대 20초 안에 만들고, 백엔드는 그 답을 60초까지 기다린다.
// 공통 API 시간 제한(10초)으로는 high 추론 단계에서 10번 중 1번꼴로 답을 받기 전에 끊겨(2026-11-29 시험),
// 챗봇 요청만 30초까지 기다린다.
export const CHATBOT_REQUEST_TIMEOUT_MS = 30_000;

// 이 시간이 지나도 답이 없으면 기다림 문구를 바꿔 화면이 멈춘 것으로 보이지 않게 한다.
// 걸릴 시간은 적지 않는다(늦어지면 약속을 어긴 것처럼 보이고, 설정이 바뀌면 문구도 고쳐야 한다).
export const CHATBOT_SLOW_NOTICE_AFTER_MS = 5_000;

export const CHATBOT_WAITING_MESSAGE = '답변을 준비하고 있습니다';
export const CHATBOT_SLOW_MESSAGE = '자료를 찾아 답을 정리하고 있어요. 조금만 기다려 주세요.';
export const CHATBOT_TIMEOUT_MESSAGE = '답이 늦어지고 있어요. 잠시 뒤 다시 물어봐 주세요.';

// axios는 시간 제한에 걸리면 ECONNABORTED(설정에 따라 ETIMEDOUT)를 낸다.
const TIMEOUT_CODES = new Set(['ECONNABORTED', 'ETIMEDOUT']);

export function getChatbotErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response && error.code && TIMEOUT_CODES.has(error.code)) return CHATBOT_TIMEOUT_MESSAGE;

    const status = error.response?.status;
    const responseData = error.response?.data as { message?: string; data?: { message?: string } } | undefined;
    const serverMessage = responseData?.message || responseData?.data?.message;

    if (status === 400) return serverMessage || '질문 내용을 다시 확인해주세요.';
    if (status === 429) return serverMessage || '질문이 잠시 많습니다. 잠시 후 다시 시도해주세요.';
    if (status && status >= 500) return '서버 응답이 원활하지 않습니다. 잠시 후 다시 시도해주세요.';

    return serverMessage || '답변 요청 중 오류가 발생했습니다.';
  }

  return '답변 요청 중 오류가 발생했습니다.';
}

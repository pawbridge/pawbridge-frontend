import type { FormEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { sendAnimalChatbotMessage, sendGeneralChatbotMessage } from '../../api/animals.api';
import {
  CHATBOT_SLOW_MESSAGE,
  CHATBOT_SLOW_NOTICE_AFTER_MS,
  CHATBOT_WAITING_MESSAGE,
  getChatbotErrorMessage,
} from '../../lib/animalChatbotWait';
import ChatIcon from '../../assets/icons/material-symbols/chat.svg?react';
import CloseIcon from '../../assets/icons/material-symbols/close.svg?react';
import SendIcon from '../../assets/icons/material-symbols/send.svg?react';

// animalId가 없으면 메인 화면처럼 특정 공고 없이 입양 일반 질문을 받는다.
interface AnimalChatbotProps {
  animalId?: number;
  animalName?: string;
  // 같은 자리에 다른 창이 열려 있을 때 여는 버튼을 숨긴다.
  hideOpenButton?: boolean;
}

type ChatRole = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  provider?: string;
}

const MAX_QUESTION_LENGTH = 500;

const createMessageId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export default function AnimalChatbot({ animalId, animalName, hideOpenButton = false }: AnimalChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [safetyNotice, setSafetyNotice] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const animalIdRef = useRef(animalId);
  const requestIdRef = useRef(0);

  useEffect(() => {
    animalIdRef.current = animalId;
    requestIdRef.current += 1;
    setIsOpen(false);
    setSessionId(undefined);
    setMessages([]);
    setQuestion('');
    setSafetyNotice('');
    setErrorMessage('');
    setIsSending(false);
  }, [animalId]);

  // 답이 오래 걸리면 기다림 문구를 바꾼다. 답이 오거나 실패하면(isSending=false) 처음 문구로 돌린다.
  useEffect(() => {
    if (!isSending) {
      setIsSlow(false);
      return undefined;
    }

    const timer = setTimeout(() => setIsSlow(true), CHATBOT_SLOW_NOTICE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isSending]);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedQuestion = question.trim();
    if (!trimmedQuestion || isSending) {
      return;
    }

    if (trimmedQuestion.length > MAX_QUESTION_LENGTH) {
      setErrorMessage(`질문은 ${MAX_QUESTION_LENGTH}자 이하로 입력해주세요.`);
      return;
    }

    const userMessage: ChatMessage = {
      id: createMessageId(),
      role: 'user',
      text: trimmedQuestion,
    };

    setMessages((prev) => [...prev, userMessage]);
    setQuestion('');
    setErrorMessage('');
    setIsSending(true);
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    try {
      const chatRequest = { sessionId, question: trimmedQuestion };
      const response = animalId === undefined
        ? await sendGeneralChatbotMessage(chatRequest)
        : await sendAnimalChatbotMessage(animalId, chatRequest);

      if (requestId !== requestIdRef.current || animalId !== animalIdRef.current) {
        return;
      }

      setSessionId(response.sessionId);
      setSafetyNotice(response.safetyNotice);
      setMessages((prev) => [
        ...prev,
        {
          id: createMessageId(),
          role: 'assistant',
          text: response.answer,
          provider: response.provider,
        },
      ]);
    } catch (error) {
      if (requestId !== requestIdRef.current || animalId !== animalIdRef.current) {
        return;
      }

      setErrorMessage(getChatbotErrorMessage(error));
    } finally {
      if (requestId === requestIdRef.current && animalId === animalIdRef.current) {
        setIsSending(false);
      }
    }
  };

  return (
    <>
      {/* 열면 데스크톱은 사이트 헤더(h-16) 아래 오른쪽 전체 높이 패널, 모바일은 전체 화면으로 덮는다. */}
      {isOpen && (
        <section
          aria-label="포우 AI"
          className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-white shadow-2xl dark:bg-card-dark sm:inset-auto sm:bottom-0 sm:right-0 sm:top-16 sm:z-40 sm:w-[440px] sm:border-l sm:border-border-light sm:dark:border-border-dark"
        >
          <div className="flex items-start justify-between gap-3 bg-brand px-5 py-4 text-brand-contrast">
            <div>
              <p className="text-sm font-bold">포우 AI</p>
              <p className="mt-1 text-xs font-medium text-brand-contrast">
                {animalId === undefined ? '보호동물 입양 준비부터 적응까지 물어보세요' : `${animalName}에 대해 물어보세요`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-full p-1 text-brand-contrast hover:bg-white/20"
              aria-label="포우 AI 닫기"
            >
              <CloseIcon aria-hidden="true" className="icon text-[20px]" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 px-4 py-4 dark:bg-brand-ink">
            {messages.length === 0 && (
              <div className="rounded-2xl border border-brand-focus bg-white p-4 text-sm text-text-light shadow-sm dark:border-brand-focus dark:bg-card-dark dark:text-text-dark">
                {/* 메인과 상세는 같은 포우 AI다. 상세에서만 공고가 있어 이 아이 설명과 비슷한 아이 찾기가 더해진다. */}
                <p className="font-bold">포우 AI가 도와드릴 수 있어요</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-gray-600 dark:text-gray-300">
                  <li>보호동물 입양 절차와 자격, 입양비 지원</li>
                  <li>데려오기 전 준비와 데려온 뒤 적응</li>
                  <li>검수된 자료로 보는 건강 정보</li>
                  {animalId !== undefined && <li>이 아이의 공고 내용 설명과 생김새가 비슷한 아이 찾기</li>}
                </ul>
                <p className="mt-3 text-xs leading-5 text-gray-600 dark:text-gray-300">
                  포우 AI는 보호소가 아니에요. 입양 신청과 방문 예약은 공고를 올린 보호소에 직접 해 주세요.
                  {animalId === undefined && ' 마음에 드는 아이는 보호동물 검색에서 찾을 수 있어요.'}
                </p>
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${
                    message.role === 'user'
                      ? 'bg-brand text-brand-contrast'
                      : 'border border-border-light bg-white text-text-light dark:border-border-dark dark:bg-stone-900 dark:text-text-dark'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{message.text}</p>
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex justify-start">
                <div
                  role="status"
                  className="max-w-[82%] rounded-2xl border border-border-light bg-white px-4 py-3 text-sm leading-6 text-gray-600 shadow-sm dark:border-border-dark dark:bg-stone-900 dark:text-gray-300"
                >
                  {/* 점 세 개가 차례로 진해졌다 흐려진다. 움직임 줄이기 설정이면 멈춘 점으로 보인다. */}
                  <span aria-hidden="true" className="mb-1 flex gap-1 py-1">
                    {[0, 200, 400].map((delay) => (
                      <span
                        key={delay}
                        className="h-1.5 w-1.5 rounded-full bg-current motion-safe:animate-pulse"
                        style={{ animationDelay: `${delay}ms` }}
                      />
                    ))}
                  </span>
                  <p>{isSlow ? CHATBOT_SLOW_MESSAGE : CHATBOT_WAITING_MESSAGE}</p>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-border-light bg-white p-4 dark:border-border-dark dark:bg-card-dark">
            {errorMessage && (
              <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-900/20 dark:text-red-300">
                {errorMessage}
              </p>
            )}

            {safetyNotice && (
              <p className="mb-2 rounded-lg bg-neutral-100 px-3 py-2 text-[11px] leading-5 text-brand-ink dark:bg-stone-800 dark:text-gray-200">
                {safetyNotice}
              </p>
            )}

            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                value={question}
                onChange={(event) => {
                  setQuestion(event.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                maxLength={MAX_QUESTION_LENGTH}
                aria-label="질문"
                placeholder="궁금한 점을 입력하세요"
                className="min-w-0 flex-1 rounded-xl border-border-light bg-white text-sm text-text-light placeholder:text-gray-400 focus:border-brand-focus focus:ring-brand-focus dark:border-border-dark dark:bg-brand-ink dark:text-text-dark"
                disabled={isSending}
              />
              <button
                type="submit"
                data-log="chat_ask"
                disabled={isSending || !question.trim()}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-contrast transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="질문 보내기"
              >
                <SendIcon aria-hidden="true" className="icon text-[20px]" />
              </button>
            </form>
            <div className="mt-2 flex items-start justify-between gap-3 text-[11px] leading-4 text-gray-500 dark:text-gray-400">
              <p>
                대화는 저장되고, 답변을 만들기 위해 외부 AI 서비스로 전달됩니다. 이름·주소·연락처는 적지 말아 주세요.{' '}
                <Link to="/privacy" className="underline underline-offset-2 hover:text-text-light dark:hover:text-text-dark">
                  자세히
                </Link>
              </p>
              <p className="shrink-0">
                {question.length}/{MAX_QUESTION_LENGTH}
              </p>
            </div>
          </div>
        </section>
      )}

      {!isOpen && !hideOpenButton && (
        <button
          type="button"
          data-log="chat_open"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-brand px-5 font-bold text-brand-contrast shadow-xl transition-transform motion-safe:hover:scale-[1.02] hover:bg-brand-hover sm:bottom-6 sm:right-6"
          aria-expanded={false}
        >
          <ChatIcon aria-hidden="true" className="icon" />
          <span className="text-sm">AI에게 물어보기</span>
        </button>
      )}
    </>
  );
}

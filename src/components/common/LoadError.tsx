import type { ReactNode } from 'react';
import Button from './Button';

// 서버 오류나 연결 문제로 화면의 자료를 받지 못했을 때 쓰는 안내. 없는 자료(404)나 빈 목록과 구분한다.
// 받아 둔 자료가 있으면 다시 받는 동안에도 오류 상태가 남으므로, 그때는 버튼을 잠가 진행 중임을 알린다.
export default function LoadError({ title, retrying, onRetry, children }: {
  title: string; retrying: boolean; onRetry: () => void; children?: ReactNode;
}) {
  return (
    <main className="flex flex-grow items-center justify-center px-4 py-16">
      <div role="alert" className="text-center">
        <p className="text-lg font-bold text-text-main dark:text-white">{title}</p>
        <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">연결 상태를 확인한 뒤 다시 시도해 주세요.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button size="medium" disabled={retrying} onClick={onRetry}>{retrying ? '다시 불러오는 중...' : '다시 시도'}</Button>
          {children}
        </div>
      </div>
    </main>
  );
}

import type { AnimalSearchParams } from '../types/api.types';
import { UsageSession } from './usageRecords';

/** 화면 전체가 함께 쓰는 기록 하나. UsageTracker가 화면을 열지 않은 동안(방문 수집을 끈 배포, 관리자)에는 무엇을 불러도 남지 않는다. */
export const usageSession = new UsageSession(() => performance.now(), () => crypto.randomUUID());

export function recordAnimalSearch({ keyword, noticeNo, page, size, ...conditions }: AnimalSearchParams, resultCount: number): void {
  void page; void size; // 다음 쪽을 넘긴 것은 새 검색이 아니다.
  usageSession.search(keyword || noticeNo, { ...conditions, category: 'animal', resultCount });
}

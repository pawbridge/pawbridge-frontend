import { useSyncExternalStore } from 'react';
import type { AnimalSearchParams } from '../types/api.types';
import { UsageSession } from './usageRecords';

/** 화면 전체가 함께 쓰는 기록 하나. UsageTracker가 화면을 열지 않은 동안(꺼짐, 관리자)에는 무엇을 불러도 남지 않는다. */
export const usageSession = new UsageSession(() => performance.now(), () => crypto.randomUUID());

const OFF_COOKIE = '__Host-pb_usage_off=1';
const listeners = new Set<() => void>();

export const isUsageOff = () => document.cookie.split('; ').includes(OFF_COOKIE);

/** 끔 표시 쿠키는 서버가 바꾼다. 바뀐 뒤 불러서 화면에 알린다. */
export function notifyUsageChoice(): void {
  listeners.forEach(listener => listener());
}

export function useUsageOff(): boolean {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, isUsageOff);
}

export function recordAnimalSearch({ keyword, noticeNo, page, size, ...conditions }: AnimalSearchParams, resultCount: number): void {
  void page; void size; // 다음 쪽을 넘긴 것은 새 검색이 아니다.
  usageSession.search(keyword || noticeNo, { ...conditions, category: 'animal', resultCount });
}

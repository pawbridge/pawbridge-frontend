import apiClient from './client';
import type { AdminDailyCount } from '../lib/adminStatistics';
import { siteApi } from './siteApi';

export interface TodayVisits { date: string; count: number }
export interface VisitPeriod {
  startDate: string;
  endDate: string;
  today: string;
  collectionStartedAt: string;
  daily: AdminDailyCount[];
}
interface Envelope<T> { data: T }

// Deliberately independent of auth interceptors: no JWT/member ID or logout on an error.
// The timeout signal also covers reading the body, not only the response headers.
async function readVisits(response: Response): Promise<TodayVisits | null> {
  if (!response.ok) throw new Error('방문 통계 요청 실패');
  if (response.status === 204) return null;
  const envelope = await response.json() as Envelope<TodayVisits>;
  const data = envelope.data;
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isSafeInteger(data.count) || data.count < 0)
    throw new Error('방문 통계 응답 형식 오류');
  return data;
}
export async function initializeVisit(): Promise<void> {
  await readVisits(await siteApi('/site-api/visits/identity'));
}
export async function countVisit(): Promise<TodayVisits | null> {
  return readVisits(await siteApi('/site-api/visits/today')); // A known bot's 204 is not a count.
}
export async function getTodayVisits(): Promise<TodayVisits> {
  // The total is the same for everyone and needs no visitor cookie, so it is read from the API directly.
  const data = await readVisits(await fetch((import.meta.env.VITE_API_BASE_URL || '') + '/api/v1/visits/today', {
    credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000),
  }));
  if (!data) throw new Error('방문 통계 응답 없음');
  return data;
}
export async function getVisitPeriod(startDate: string, endDate: string): Promise<VisitPeriod> {
  return (await apiClient.get<Envelope<VisitPeriod>>('/api/v1/admin/visits/stats/period', {
    params: { startDate, endDate },
  })).data.data;
}

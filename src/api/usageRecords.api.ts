import type { UsageItem } from '../lib/usageRecords';
import { useAuthStore } from '../store/authStore';
import { siteApi } from './siteApi';

export type SendResult = 'sent' | 'cookie-required' | 'unavailable';

const RECORDS = '/site-api/usage-records';
// 받지 않는 상태(꺼짐, 없는 주소)면 이 화면을 다시 열 때까지 보내지 않는다.
const UNAVAILABLE = [403, 404, 405];

const batch = (items: UsageItem[]) => JSON.stringify({ automation: navigator.webdriver === true, items });

export async function sendUsageRecords(items: UsageItem[]): Promise<SendResult> {
  // 로그인했으면 서버가 토큰에서 회원 번호를 읽는다. 만료된 토큰이면 비로그인으로 받으므로 재발급하지 않는다.
  const response = await siteApi(RECORDS, batch(items), useAuthStore.getState().accessToken);
  if (response.status === 409) return 'cookie-required';
  return UNAVAILABLE.includes(response.status) ? 'unavailable' : 'sent';
}

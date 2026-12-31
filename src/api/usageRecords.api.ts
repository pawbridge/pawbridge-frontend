import type { UsageItem } from '../lib/usageRecords';
import { siteApi } from './siteApi';

export type SendResult = 'sent' | 'cookie-required' | 'unavailable';

const RECORDS = '/site-api/usage-records';
// 받지 않는 상태(꺼짐, 없는 주소)면 이 화면을 다시 열 때까지 보내지 않는다.
const UNAVAILABLE = [403, 404, 405];

const batch = (items: UsageItem[]) => JSON.stringify({ automation: navigator.webdriver === true, items });

export async function sendUsageRecords(items: UsageItem[]): Promise<SendResult> {
  const response = await siteApi(RECORDS, batch(items));
  if (response.status === 409) return 'cookie-required';
  return UNAVAILABLE.includes(response.status) ? 'unavailable' : 'sent';
}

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

/** 화면을 떠나는 순간에도 보내지는 방식. 답은 받을 수 없다. */
export function sendUsageRecordsOnLeave(items: UsageItem[]): void {
  navigator.sendBeacon(RECORDS, new Blob([batch(items)], { type: 'application/json' }));
}

/** 서버가 이 브라우저의 기록을 지운 뒤에만 성공한다. */
export async function changeUsageChoice(choice: 'opt-out' | 'opt-in'): Promise<void> {
  const response = await siteApi(`${RECORDS}/${choice}`);
  if (!response.ok) throw new Error('이용 기록 설정 변경 실패');
}

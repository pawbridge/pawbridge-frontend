import { validDate } from './shelterDiscovery.ts';

// 날짜 칸에 보이는 글("2026. 12. 08.")과 저장값("2026-12-08")을 오간다.
export function formatDateText(value: string): string {
  return validDate(value) ? `${value.replaceAll('-', '. ')}.` : '';
}

// 직접 쓴 글을 저장값으로 바꾼다. 다 쓰지 않았거나 달력에 없는 날짜는 빈 값이다.
export function parseDateText(text: string): string {
  const parts = /^\s*(\d{4})(\d{2})(\d{2})\s*$/.exec(text) || /^\s*(\d{4})[\s.\-/]+(\d{1,2})[\s.\-/]+(\d{1,2})[\s.]*$/.exec(text);
  if (!parts) return '';
  const value = `${parts[1]}-${parts[2].padStart(2, '0')}-${parts[3].padStart(2, '0')}`;
  return validDate(value) ? value : '';
}

// 보내기 전에 날짜 칸을 확인한다. 쓰다 만 날짜와 max 뒤의 날짜면 알릴 문구를, 문제가 없거나 빈칸이면 ''를 돌려준다.
export function dateProblem(nameWithParticle: string, value: string, unreadable: boolean, max = ''): string {
  if (!value && unreadable) return `${nameWithParticle} 확인해 주세요. 2026. 12. 08.처럼 써 주세요.`;
  if (max && value > max) return `${nameWithParticle} 확인해 주세요. 오늘까지의 날짜만 쓸 수 있어요.`;
  return '';
}

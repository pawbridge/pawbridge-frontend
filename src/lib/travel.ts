import type { TravelImageItem, TravelPlace, TravelRegion, TravelVisitInformation } from '../types/travel.types';

// Provider legal-district codes include five-digit Sejong; membership comes from the regions API.
export function travelConditionsNotice(status: string, available: boolean): string | null {
  if (status === 'PREPARING') return '동반 조건 확인 중입니다. 기본 장소 정보를 먼저 제공하고 있어요.';
  if (status === 'FAILED') return '동반 조건을 아직 확보하지 못했습니다. 방문 전 운영처에 확인해 주세요.';
  if (status === 'STALE') return '동반 조건을 다시 확인 중입니다. 기존 안내와 현재 조건이 다를 수 있어요.';
  return available ? null : '제공된 동반 조건 정보가 없습니다. 방문 전 운영처에 확인해 주세요.';
}

export const isTravelRegionCode = (value: string): boolean => value.length >= 2 && value.length <= 5 && !/[^0-9]/.test(value);
export const isTravelContentId = (value: string): boolean => value.length >= 1 && value.length <= 20 && !/[^0-9]/.test(value);

// Only the three public GET routes bypass the shared client's login redirect.
export function isPublicTravelRequest(url: string, method?: string): boolean {
  return method?.toLowerCase() === 'get'
    && !/[\r\n]/.test(url)
    && /^\/api\/v1\/places(?:\/regions|\/[0-9]{1,20})?(?:\?[^#]*)?$/.test(url);
}

// URLs are one-based for people; the API and Pagination component are zero-based.
export function travelPage(values: string[]): number | null {
  if (!values.length) return 0;
  if (values.length !== 1 || !/^[1-9][0-9]{0,9}$/.test(values[0])) return null;
  const value = Number(values[0]);
  return value <= 2147483647 ? value - 1 : null;
}

export function travelListPath(areaCode: string, page = 0): string {
  if (!isTravelRegionCode(areaCode)) return '/travel';
  const suffix = Number.isInteger(page) && page > 0 && page < 2147483647 ? `&page=${page + 1}` : '';
  return `/travel?areaCode=${areaCode}${suffix}`;
}

export function travelImageUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'tong.visitkorea.or.kr'
      && !url.username && !url.password && !url.port && !url.search && !url.hash
      && /^\/cms\/resource\/[0-9]+\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/.test(url.pathname)
      ? url.href : null;
  } catch {
    return null;
  }
}

// TourAPI descriptions may contain line breaks encoded as markup. Never render HTML.
export function travelText(value: string | null): string {
  return (value ?? '').replace(/<br\s*\/?\s*>/gi, '\n').trim();
}

// Line breaks for TourAPI list fields (visit information, provider extras, pet conditions). The collector drops the
// provider's own breaks, so items run together ("필수- 배변봉투", "16,000원※ 단체"). Agreed rules (2026-12-06, 861 places):
// break before a bullet dash, ※ note, * note, [heading] and " / "; keep ranges, "( … )" and routes whole.
// Not for the overview or the contact field. No lookbehind: Vite's default target (safari16) turns regex literals
// with lookbehind into new RegExp, which Safari 16.0-16.3 rejects when the module loads.
const STOP = '[가-힣A-Za-z][^\\s\\-\\[\\]]*'; // one route stop: a single word starting with a letter
// 3+ stops joined by " - " ("주차장 - 계류정원 - 하늘연못정원") are a route, not bullets.
const ROUTE = new RegExp(`(^|[\\s:])(${STOP}(?:[ \\t]+-[ \\t]+${STOP}){2,})(?=[ \\t]*$|[ \\t]*\\n|[ \\t]{2,}|[ \\t]*\\[)`, 'g');
const KEEP = '\u0000'; // the collector strips control characters, so this never occurs in provider text
const DASH = /[ \t]*-[ \t]+/g;
// A number with an optional unit at the end of the text before a dash, and at the start of the text after it.
const UNIT = '(?:개월|시간|원|월|일|층|명|세|시|분|초|회|대|인|주|년|박|kg|km|cm|mm|m|%|㎏|㎞|㎝|㎡|㎢)';
const NUMBER_BEFORE = new RegExp(`(^|[^0-9:.,])([0-9][0-9,.]*)(${UNIT})?$`);
const NUMBER_AFTER = new RegExp(`^([0-9][0-9,.]*)(${UNIT})?(?![0-9:~∼])`);

// A dash that is not a bullet: at the start, inside "( … )", a phone number split by a space, a time or number range.
function isKeptDash(before: string, dash: string, after: string): boolean {
  if (!/\S$/.test(before)) return true;
  if (/\([^()\n]*$/.test(before) && /^[^()\n]*\)/.test(after)) return true;             // (11월 중순- 3월 중순)
  if (/(?:^|[^0-9-])[0-9]{2,4}-[0-9]{3,4}$/.test(before)) return true;                  // 051-519- 3500
  const spacedTime = /[0-9]:[0-9]{2}$/.test(before) && /^[ \t]/.test(dash);
  if (spacedTime && /^(?:(?:익일|다음날|다음 날)[ \t]*)?[0-9]{1,2}:[0-9]{2}(?![0-9~∼])/.test(after)) return true; // 10:00 - 22:00, 09:00 - 익일 02:00
  if (/[0-9](?:월|일)[ \t]*(?:초|상순|중순|하순|말)$/.test(before) && /^[0-9]{1,2}(?:월|일)/.test(after)) return true; // 11월 중순 - 3월 중순
  if (/[A-Za-z]$/.test(before) && /^[a-z]/.test(after)) return true;                     // e- mail
  const left = NUMBER_BEFORE.exec(before), right = NUMBER_AFTER.exec(after);
  if (!left || !right) return false;
  // 3.1 - 10.31, 1/1 - 12/31, 판교로 12- 3; 10,000원 - 15,000원, 3월 - 5월 (same unit); 1 - 2층 (unit only on the right)
  return (!left[3] && !right[2]) || (!!right[2] && (left[3] === right[2] || !left[3]));
}

const LINE_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/([0-9]:[0-9]{2})-(?!익일|다음날|자정|새벽)(?=[가-힣])/g, '$1\n- '], // 17:00-입장 마감, not 10:00-익일 02:00
  [/([^\s(])[ \t]*(?=※)/g, '$1\n'],                                       // …17:00※ 기상 …, not "(※ …"
  [/([^\s(*])[ \t]*(?=\*[ \t]?[가-힣])/g, '$1\n'],                       // …합니다.*반려견 …, not 5*3 or "(*전시"
  [/([^\s[(])[ \t]*(?=\[[^\]\n]{1,60}\])/g, '$1\n'],                     // …1,500원[단체]
  [/(\.)[ \t]+\/[ \t]+(?=\S)/g, '$1\n'],                                  // 필수입니다. / 1인 당 …
];
// "가능요금 (무료)", "가능 (소형 100대)요금 (무료)": two parking items run together.
const PARKING_FEE: readonly [RegExp, string] = [/(가능|\))[ \t]*(?=요금[ \t]*\()/g, '$1\n'];

export function travelListText(value: string | null, { parking = false }: { parking?: boolean } = {}): string {
  let text = travelText(value).replace(/\r\n?/g, '\n').replace(/-{2,}(?=[ \t])/g, '-'); // "-- 해변산책" is one bullet
  if (text === '-') return text; // the provider's "none"
  text = text.replace(ROUTE, (match: string, lead: string, route: string, offset: number, whole: string) =>
    /[-\]][ \t]*$/.test(whole.slice(0, offset) + lead) ? match : lead + route.replace(/-/g, KEEP)); // after "-" it is the first bullet
  text = text.replace(DASH, (dash: string, offset: number, whole: string) =>
    isKeptDash(whole.slice(0, offset), dash, whole.slice(offset + dash.length)) ? dash : '\n- ');
  for (const [pattern, replacement] of parking ? [...LINE_RULES, PARKING_FEE] : LINE_RULES) text = text.replace(pattern, replacement);
  return text.replaceAll(KEEP, '-')
    .replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{2,}/g, '\n') // blank lines, the provider's included, are dropped in list fields
    .replace(/(^|\n)-\n(?=[^\s※*[-])/g, '$1- ')            // a bullet dash cut off from its text, unless the next line has its own marker
    .replace(/(^|\n)-(?=\n|$)/g, '')                         // a dash left alone on its line
    .replace(/(^|\n)-[ \t]{2,}/g, '$1- ')
    .trim();
}

// Customary administrative order (서울, 부산 … 제주). Former and merged codes sit where people look for them;
// codes the list does not know keep the API order after the known ones.
const TRAVEL_REGION_ORDER = ['11', '26', '27', '28', '29', '30', '31', '36110', '41', '51', '42', '43', '44', '52', '45', '12', '46', '47', '48', '50'];

export function sortTravelRegions<T extends { code: string }>(items: T[]): T[] {
  const rank = (code: string) => {
    const index = TRAVEL_REGION_ORDER.indexOf(code);
    return index < 0 ? TRAVEL_REGION_ORDER.length : index;
  };
  return [...items].sort((first, second) => rank(first.code) - rank(second.code));
}

const isPlaceCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

export function travelPlaceCountLabel(value: number | null | undefined): string | null {
  return isPlaceCount(value) ? `장소 ${value.toLocaleString('ko-KR')}곳` : null;
}

const companionAreaLabels: Record<string, string> = { ALL: '전 구역 동반', PARTIAL: '일부 구역 동반' };
const breedRuleLabels: Record<string, string> = { ALL_BREEDS: '전 견종', CONDITIONAL: '견종 조건 있음' };

// 목록 카드의 동반 배지 문구(Figma 105 B안). 동반 구역을 모르면 견종보다 "확인 필요"를 먼저 알린다.
// 칸이 없는 예전 API(undefined)에서는 모든 카드에 "확인 필요"가 붙지 않게 배지를 빼 둔다.
export function travelCompanionBadges(place: Pick<TravelPlace, 'companionArea' | 'breedRule'>): string[] {
  if (place.companionArea === undefined) return [];
  const area = place.companionArea ? companionAreaLabels[place.companionArea] : undefined;
  if (!area) return ['동반 조건 확인 필요'];
  const breed = place.breedRule ? breedRuleLabels[place.breedRule] : undefined;
  return breed ? [area, breed] : [area];
}

export function travelTotalPlaceCount(items: TravelRegion[]): number | null {
  if (!items.length || !items.every(item => isPlaceCount(item.placeCount))) return null;
  return items.reduce((total, item) => total + (item.placeCount ?? 0), 0);
}

export interface TravelVisitItem { label: string; text: string }

type VisitField = Exclude<keyof TravelVisitInformation, 'contentTypeId' | 'additionalItems' | 'status' | 'fetchedAt'>;

// Approved order (Figma 103): what a visitor checks first, then contact, then the rest.
// Provider extras with a known meaning join the slot after the matching field; unknown ones go last.
const VISIT_FIELDS: ReadonlyArray<readonly [VisitField, string, readonly string[]]> = [
  ['usageHours', '이용 시간', []],
  ['restDate', '쉬는 날', []],
  ['usageFee', '이용 요금', ['입장료', '이용요금', '시설이용료']],
  ['parking', '주차', []],
  ['parkingFee', '주차 요금', ['주차요금']],
  ['informationCenter', '문의', []],
  ['reservation', '예약 안내', ['내국인예약안내', '외국인예약안내']],
  ['openPeriod', '운영 기간', []],
  ['usageSeason', '이용 시기', []],
  ['estimatedDuration', '소요 시간', []],
  ['ageRange', '이용 연령', []],
  ['experienceGuide', '체험 안내', []],
  ['discountInformation', '할인 정보', []],
  ['scale', '규모', []],
];
const EXTRA_LABELS: Record<string, string> = { 주차요금: '주차 요금' };

export function travelVisitItems(info: TravelVisitInformation | null | undefined): TravelVisitItem[] {
  if (!info) return [];
  const items: TravelVisitItem[] = [];
  // Contact text stays whole: only its first number becomes a link.
  const add = (label: string, value: string | null, field?: VisitField) => {
    const text = field === 'informationCenter' ? travelText(value) : travelListText(value, { parking: field === 'parking' });
    if (text && !items.some(item => item.label === label && item.text === text)) items.push({ label, text });
  };
  const extras = (info.additionalItems ?? [])
    .map(item => ({ name: (item.name ?? '').replace(/\s+/g, ''), text: item.text }))
    .filter(item => item.name);
  const used = new Set<string>();
  for (const [field, label, extraNames] of VISIT_FIELDS) {
    add(label, info[field], field);
    for (const extra of extras.filter(item => extraNames.includes(item.name))) {
      used.add(extra.name);
      // An extra that repeats its field's value adds nothing.
      if (travelText(extra.text) !== travelText(info[field])) add(EXTRA_LABELS[extra.name] ?? extra.name, extra.text);
    }
  }
  for (const extra of extras) if (!used.has(extra.name)) add(extra.name, extra.text);
  return items;
}

export interface TravelGalleryImage { url: string; thumbnailUrl: string }

// Public-licence types the service may show (Type2 and unknown types stay hidden).
const SHOWN_COPYRIGHT_TYPES = ['Type1', 'Type3'];

// Representative photo first, then provider photos; each photo once.
export function travelGalleryImages(place: TravelPlace, images: TravelImageItem[] | undefined): TravelGalleryImage[] {
  const gallery: TravelGalleryImage[] = [];
  const add = (url: string | null, thumbnailUrl: string | null) => {
    if (url && !gallery.some(item => item.url === url)) gallery.push({ url, thumbnailUrl: thumbnailUrl ?? url });
  };
  const representative = travelImageUrl(place.imageUrl);
  add(representative, representative);
  for (const image of images ?? []) {
    if (SHOWN_COPYRIGHT_TYPES.includes(image.copyrightType ?? '')) add(travelImageUrl(image.originalUrl), travelImageUrl(image.thumbnailUrl));
  }
  return gallery;
}

export interface TravelPhoneLink { before: string; number: string; href: string; after: string }

// Korean landline, mobile and 15xx/16xx/18xx representative numbers. Dates and short codes are not phone numbers.
// The character before the number is captured, not looked behind: Safari before 16.4 has no lookbehind.
const PHONE = /(^|[^0-9])(0[0-9]{1,2}-?[0-9]{3,4}-?[0-9]{4}|1[568][0-9]{2}-?[0-9]{4})(?![0-9])/;

export function travelPhoneLink(text: string): TravelPhoneLink | null {
  const match = PHONE.exec(text);
  if (!match) return null;
  const [, lead, number] = match;
  const start = match.index + lead.length;
  return { before: text.slice(0, start), number, href: `tel:${number.replace(/-/g, '')}`, after: text.slice(start + number.length) };
}

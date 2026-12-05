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
  const add = (label: string, value: string | null) => {
    const text = travelText(value);
    if (text && !items.some(item => item.label === label && item.text === text)) items.push({ label, text });
  };
  const extras = (info.additionalItems ?? [])
    .map(item => ({ name: (item.name ?? '').replace(/\s+/g, ''), text: item.text }))
    .filter(item => item.name);
  const used = new Set<string>();
  for (const [field, label, extraNames] of VISIT_FIELDS) {
    add(label, info[field]);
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
const PHONE = /(?<![0-9])(0[0-9]{1,2}-?[0-9]{3,4}-?[0-9]{4}|1[568][0-9]{2}-?[0-9]{4})(?![0-9])/;

export function travelPhoneLink(text: string): TravelPhoneLink | null {
  const match = PHONE.exec(text);
  if (!match) return null;
  const number = match[1];
  return { before: text.slice(0, match.index), number, href: `tel:${number.replace(/-/g, '')}`, after: text.slice(match.index + number.length) };
}

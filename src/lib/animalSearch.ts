import type { AnimalAgeGroup, AnimalSearchParams } from '../types/api.types';
import { normalizeAnimalRegion, shortAnimalRegionName } from './animalRegions.ts';
import { validIntakeRange } from './shelterDiscovery.ts';

export const defaultAnimalSearch = { page: 0, size: 20, sort: 'createdAt,desc', status: 'PROTECT' as const };
export const maxAnimalSearchResults = 10_000;
export const relevanceAnimalSearchSort = 'relevance,desc';
const textKeys = ['keyword', 'noticeNo', 'species', 'breed', 'gender', 'neuterStatus', 'status', 'region', 'city'] as const;
const numberKeys = ['page', 'size', 'minAge', 'maxAge', 'shelterId'] as const;
const sorts = [relevanceAnimalSearchSort, 'createdAt,desc', 'happenDate,desc', 'noticeEndDate,asc', 'age,asc'];
// API가 받는 값만 주소에서 읽는다. 모르는 값을 보내면 400이 나고, 화면은 다시 시도해도 풀리지 않는 오류 안내를 보인다.
const allowedTextValues: Partial<Record<(typeof textKeys)[number], readonly string[]>> = {
  species: ['DOG', 'CAT', 'ETC'],
  gender: ['MALE', 'FEMALE', 'UNKNOWN'],
  neuterStatus: ['YES', 'NO', 'UNKNOWN'],
};

export const animalAgeGroups: { value: AnimalAgeGroup; label: string }[] = [
  { value: 'UNDER_ONE', label: '1살 미만' },
  { value: 'ONE_TO_SIX', label: '1~6살' },
  { value: 'SEVEN_PLUS', label: '7살 이상' },
];
// "공고 7일 안에 끝남" 체크가 보내는 값
export const animalNoticeEndSoonDays = 7;
const maxNoticeEndWithinDays = 30;
// "보호중인 동물만"을 끈 상태를 주소에 남기는 값. API에는 status를 보내지 않는다.
const allStatusesParam = 'ALL';
// 공고번호 모양: 시도-시군구(숫자 붙을 수 있음)-연도-일련번호 (예: 경남-사천-2026-00027, 경남-창원1-2026-00260)
const noticeNoPattern = /^[가-힣]+-[가-힣]+\d*-\d{4}-\d+$/;

// 고른 구간을 화면 순서대로 정리하고 중복과 모르는 값을 뺀다.
function normalizeAgeGroups(values: readonly string[] | undefined): AnimalAgeGroup[] {
  if (!values) return [];
  return animalAgeGroups.map((group) => group.value).filter((value) => values.includes(value));
}

export function readAnimalSearch(params: URLSearchParams): AnimalSearchParams {
  const fields: Record<string, string | number> = {};
  for (const key of textKeys) {
    const value = params.get(key);
    if (key === 'status' && value === allStatusesParam) continue;
    const allowed = allowedTextValues[key];
    if (value && allowed && !allowed.includes(value)) continue;
    if (value) fields[key] = key === 'region' ? normalizeAnimalRegion(value) : value;
  }
  const allStatuses = params.get('status') === allStatusesParam;
  for (const key of numberKeys) {
    const raw = params.get(key);
    if (!raw || !/^\d+$/.test(raw)) continue;
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) continue;
    if ((key === 'size' || key === 'shelterId') && value === 0) continue;
    if (key === 'size' && value > 100) continue;
    fields[key] = value;
  }
  const ageGroup = normalizeAgeGroups(params.getAll('ageGroup'));
  const noticeEndWithinDays = params.get('noticeEndWithinDays') || '';
  const noticeEndDays = Number(noticeEndWithinDays);
  const intakeFrom = params.get('intakeFrom') || '';
  const intakeTo = params.get('intakeTo') || '';
  if (validIntakeRange(intakeFrom, intakeTo)) Object.assign(fields, { intakeFrom, intakeTo });
  if (typeof fields.noticeNo === 'string' && !fields.shelterId) {
    return {
      ...defaultAnimalSearch,
      status: undefined,
      noticeNo: fields.noticeNo,
      page: typeof fields.page === 'number' ? fields.page : 0,
      size: typeof fields.size === 'number' ? fields.size : defaultAnimalSearch.size,
    };
  }
  const sort = params.get('sort');
  const hasRelevanceTerms = Boolean(fields.keyword || fields.breed);
  if (sort && sorts.includes(sort) && (sort !== relevanceAnimalSearchSort || hasRelevanceTerms)) {
    fields.sort = sort;
  } else if (hasRelevanceTerms) {
    fields.sort = relevanceAnimalSearchSort;
  }
  return { ...defaultAnimalSearch, ...fields,
    ...(allStatuses ? { status: undefined } : {}),
    ...(ageGroup.length ? { ageGroup } : {}),
    ...(/^\d+$/.test(noticeEndWithinDays) && noticeEndDays >= 1 && noticeEndDays <= maxNoticeEndWithinDays
      ? { noticeEndWithinDays: noticeEndDays } : {}),
    ...(fields.shelterId && fields.intakeFrom ? { status: 'PROTECT' as const } : {}) };
}

export function applyAnimalSearchFilters(
  current: AnimalSearchParams,
  next: AnimalSearchParams,
): AnimalSearchParams {
  const currentKeyword = current.keyword?.trim() || '';
  const nextKeyword = next.keyword?.trim() || '';
  const currentBreed = current.breed?.trim() || '';
  const nextBreed = next.breed?.trim() || '';
  const nextNoticeNo = next.noticeNo?.trim() || '';
  const hasRelevanceTerms = Boolean(nextKeyword || nextBreed);
  let sort = next.sort || defaultAnimalSearch.sort;

  if (nextNoticeNo && nextNoticeNo !== current.noticeNo?.trim()) {
    return {
      ...defaultAnimalSearch,
      status: undefined,
      noticeNo: nextNoticeNo,
      page: 0,
    };
  }

  if (hasRelevanceTerms && (nextKeyword !== currentKeyword || nextBreed !== currentBreed)) {
    sort = relevanceAnimalSearchSort;
  } else if (!hasRelevanceTerms && sort === relevanceAnimalSearchSort) {
    sort = defaultAnimalSearch.sort;
  }

  const ageGroup = normalizeAgeGroups(next.ageGroup);
  return {
    ...next,
    keyword: nextKeyword || undefined,
    noticeNo: nextNoticeNo || undefined,
    breed: nextBreed || undefined,
    ageGroup: ageGroup.length ? ageGroup : undefined,
    // 나이 구간을 고르면 예전 주소의 숫자 나이 조건은 함께 쓰지 않는다.
    minAge: ageGroup.length ? undefined : next.minAge,
    maxAge: ageGroup.length ? undefined : next.maxAge,
    sort,
    page: 0,
  };
}

export function isAnimalNoticeNo(text: string): boolean {
  return noticeNoPattern.test(text.trim());
}

// 검색칸 하나로 받은 글을 공고번호 조회나 특징 검색 조건으로 바꾼다.
export function searchAnimalText(current: AnimalSearchParams, text: string): AnimalSearchParams {
  const value = text.trim();
  if (value && isAnimalNoticeNo(value)) {
    return { ...current, keyword: undefined, noticeNo: value };
  }
  const base = current.noticeNo ? defaultAnimalSearch : current;
  return { ...base, keyword: value || undefined, noticeNo: undefined };
}

// 조건을 바꾸면 공고번호 조회를 끝내고, 공고번호 조회 중이었다면 기본 조건 위에 적용한다.
export function changeAnimalConditions(
  current: AnimalSearchParams,
  patch: Partial<AnimalSearchParams>,
): AnimalSearchParams {
  const base = current.noticeNo ? defaultAnimalSearch : current;
  return { ...base, noticeNo: undefined, ...patch };
}

export function animalAgeGroupLabel(ageGroup: readonly AnimalAgeGroup[] | undefined): string {
  const groups = normalizeAgeGroups(ageGroup);
  if (groups.length === 0) return '나이';
  if (groups.length === 1) return animalAgeGroups.find((group) => group.value === groups[0])!.label;
  return `나이 ${groups.length}개`;
}

export function animalRegionLabel(filters: AnimalSearchParams): string {
  if (!filters.region) return '지역';
  return [shortAnimalRegionName(filters.region), filters.city].filter(Boolean).join(' ');
}

export function animalGenderLabel(gender: AnimalSearchParams['gender']): string {
  if (gender === 'MALE') return '수컷';
  if (gender === 'FEMALE') return '암컷';
  if (gender === 'UNKNOWN') return '성별 모름';
  return '성별';
}

// 예전 주소의 숫자 나이 조건 글자(예: 2~5살)
export function legacyAnimalAgeLabel(filters: AnimalSearchParams): string | null {
  const { minAge, maxAge } = filters;
  if (minAge === undefined && maxAge === undefined) return null;
  if (minAge !== undefined && maxAge !== undefined) return `${minAge}~${maxAge}살`;
  return minAge !== undefined ? `${minAge}살 이상` : `${maxAge}살 이하`;
}

// 동물 종류를 뺀 켜진 조건의 짧은 이름. 개수가 모바일 "필터 N개 적용"의 N이다.
export function activeAnimalFilterLabels(filters: AnimalSearchParams): string[] {
  const labels: string[] = [];
  if (filters.region) labels.push(animalRegionLabel(filters));
  if (filters.gender) labels.push(animalGenderLabel(filters.gender));
  if (filters.ageGroup?.length) labels.push(animalAgeGroupLabel(filters.ageGroup));
  const legacyAge = legacyAnimalAgeLabel(filters);
  if (legacyAge) labels.push(legacyAge);
  if (filters.breed) labels.push(`품종 ${filters.breed}`);
  if (filters.status === 'PROTECT') labels.push('보호중');
  if (filters.noticeEndWithinDays) labels.push(`공고 ${filters.noticeEndWithinDays}일`);
  return labels;
}

// 검색어나 조건이 처음 화면과 다른지. 정렬과 페이지는 조건으로 보지 않는다.
export function hasAnimalSearchConditions(filters: AnimalSearchParams): boolean {
  return Boolean(
    filters.keyword || filters.noticeNo || filters.species || filters.breed || filters.region || filters.city
    || filters.gender || filters.ageGroup?.length || filters.minAge !== undefined || filters.maxAge !== undefined
    || filters.noticeEndWithinDays || filters.status !== defaultAnimalSearch.status,
  );
}

export function hasAnimalRelevanceSearch(filters: AnimalSearchParams): boolean {
  return Boolean(filters.keyword?.trim() || filters.breed?.trim());
}

export function writeAnimalSearch(filters: AnimalSearchParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of [...textKeys, ...numberKeys, 'sort', 'intakeFrom', 'intakeTo'] as const) {
    const value = filters[key];
    if (value === undefined || value === '') continue;
    if (key in defaultAnimalSearch && value === defaultAnimalSearch[key as keyof typeof defaultAnimalSearch]) continue;
    params.set(key, key === 'region' ? normalizeAnimalRegion(String(value)) : String(value));
  }
  if (!filters.status && !filters.noticeNo) params.set('status', allStatusesParam);
  // 나이 구간은 API와 같이 ageGroup=UNDER_ONE&ageGroup=SEVEN_PLUS처럼 이름을 반복한다.
  for (const group of normalizeAgeGroups(filters.ageGroup)) params.append('ageGroup', group);
  if (filters.noticeEndWithinDays) params.set('noticeEndWithinDays', String(filters.noticeEndWithinDays));
  return params;
}

export function animalSearchReturnTo(value: unknown): string {
  return typeof value === 'string' && (value === '/animals' || value.startsWith('/animals?')) ? value : '/animals';
}

export function visibleAnimalSearchPages(totalPages: number, pageSize: number): number {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) return 0;
  return Math.min(totalPages, Math.floor(maxAnimalSearchResults / pageSize));
}

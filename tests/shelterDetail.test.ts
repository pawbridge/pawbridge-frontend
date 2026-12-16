import test from 'node:test';
import assert from 'node:assert/strict';
import { readShelterAnimals, writeShelterAnimals, shelterAnimalRequest, shelterLastValidPage, shelterPageCount, shelterDetailReturnTo, shelterDetailPath, shelterDetailUrl, shelterHoursRows } from '../src/lib/shelterDetail.ts';
import type { ShelterHoursRows, ShelterPublicHours } from '../src/lib/shelterDetail.ts';
import { readShelterView, saveShelterView } from '../src/lib/shelterViewSnapshot.ts';

test('보호소 상세는 기간 전체 보호중 동물을 12마리씩 조회한다', () => {
  assert.deepEqual(shelterAnimalRequest(59, readShelterAnimals(new URLSearchParams())), {
    page: 0, species: undefined, sort: 'happenDate,desc', shelterId: 59, status: 'PROTECT', size: 12,
  });
});
test('필터·정렬·페이지와 원래 진입 화면을 URL로 왕복 보존한다', () => {
  const params = new URLSearchParams({ returnTo: '/animals/42' });
  const filters = { page: 21, species: 'CAT' as const, sort: 'happenDate,asc' as const, intakeFrom: '2026-09-01', intakeTo: '2026-10-10' };
  const written = writeShelterAnimals(params, filters);
  assert.deepEqual(readShelterAnimals(written), filters);
  assert.equal(written.get('returnTo'), '/animals/42');
  assert.equal(writeShelterAnimals(written, { ...filters, page: 0, species: '', intakeFrom: undefined, intakeTo: undefined }).get('page'), null);
  assert.equal(writeShelterAnimals(written, readShelterAnimals(params)).get('intakeFrom'), null);
});
test('잘못된 필터·날짜와 지나친 페이지는 API의 안전한 범위로 제한한다', () => {
  for (const page of ['-1', 'NaN', '2.5', '999999999999999999999']) assert.equal(readShelterAnimals(new URLSearchParams({ page })).page, 0);
  assert.equal(readShelterAnimals(new URLSearchParams('page=9999')).page, 832);
  assert.deepEqual(readShelterAnimals(new URLSearchParams('species=bad&sort=bad&intakeFrom=2026-02-29&intakeTo=2026-03-01')), { page: 0, species: '', sort: 'happenDate,desc' });
  assert.equal(shelterPageCount(1000), 833);
  assert.ok((shelterLastValidPage(9999, 1000) + 1) * 12 <= 10_000);
});
test('마지막 페이지가 줄거나 빈 결과가 되면 유효한 마지막 페이지로 복구한다', () => {
  assert.equal(shelterLastValidPage(21, 22), 21);
  assert.equal(shelterLastValidPage(21, 3), 2);
  assert.equal(shelterLastValidPage(21, 0), 0);
  assert.equal(shelterLastValidPage(0, 1), 0);
});
test('보호소 상세 주소에는 출발 화면을 넣지 않고 동물 목록은 기간 전체다', () => {
  const url = new URL(shelterDetailUrl('350650201200001'), 'https://example.test');
  assert.equal(url.pathname, '/shelters/350650201200001');
  assert.equal(url.search, '');
  assert.equal(readShelterAnimals(url.searchParams).intakeFrom, undefined);
});
test('복귀 주소는 내부 동물·보호소 경로만 허용한다', () => {
  for (const url of ['/animals/42', '/animals?species=CAT&page=2', '/shelters?keyword=제주']) assert.equal(shelterDetailReturnTo(url), url);
  for (const url of ['//evil.test', 'https://evil.test', '/animals/../admin', '/shelters-other', '/animals/0']) assert.equal(shelterDetailReturnTo(url), '/shelters');
  assert.equal(shelterDetailPath('/shelters/350650201200001?page=2'), '/shelters/350650201200001?page=2');
  assert.equal(shelterDetailPath('/shelters/../admin'), undefined);
});
test('복귀 스크롤과 펼친 보호현황은 진입 기록별로 보존하고 20개로 제한한다', () => {
  saveShelterView('origin', { scrollY: 1234, expanded: [59] });
  saveShelterView('origin', { scrollY: 1300 });
  assert.deepEqual(readShelterView('origin'), { scrollY: 1300, expanded: [59] });
  readShelterView('origin')!.expanded.push(1);
  assert.deepEqual(readShelterView('origin')!.expanded, [59]);
  for (let i = 0; i < 20; i++) saveShelterView(`entry-${i}`, { scrollY: i });
  assert.equal(readShelterView('origin'), undefined);
});
test('운영시간 카드는 같은 시설을 모아 정한 값을 줄마다 적고, 값이 없으면 원문 대신 없음으로 적는다', () => {
  const none = '등록된 정보가 없어요';
  const cases: [string, ShelterPublicHours | undefined, ShelterHoursRows][] = [
    ['① 같은 시설 6건', { weekdayOpen: '10:00', weekdayClose: '17:00', weekendOpen: '09:00', weekendClose: '17:00', closedDays: ['일요일', '공휴일'], yearRound: false },
      { weekday: '10:00 – 17:00', weekend: '09:00 – 17:00', closedDays: '일요일, 공휴일' }],
    ['② 토·일 모두 휴무', { weekdayOpen: '09:00', weekdayClose: '18:00', closedDays: ['토요일', '일요일'], yearRound: false },
      { weekday: '09:00 – 18:00', weekend: '휴무', closedDays: '토요일, 일요일' }],
    ['③·④ 모아 정한 값 없음', undefined, { weekday: none, weekend: none, closedDays: none }],
    ['⑤ 휴무 없음', { weekdayOpen: '09:00', weekdayClose: '18:00', weekendOpen: '10:00', weekendClose: '17:00', closedDays: [], yearRound: true },
      { weekday: '09:00 – 18:00', weekend: '10:00 – 17:00', closedDays: '연중무휴 (방문 전 전화로 확인해 주세요)' }],
    ['시각이 한쪽만', { weekdayOpen: '09:00', closedDays: ['일요일'], yearRound: false }, { weekday: none, weekend: none, closedDays: '일요일' }],
  ];
  for (const [name, hours, rows] of cases) assert.deepEqual(shelterHoursRows(hours), rows, name);
});

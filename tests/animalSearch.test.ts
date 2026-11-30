import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAnimalSearchFilters, readAnimalSearch, writeAnimalSearch, defaultAnimalSearch, animalSearchReturnTo, hasAnimalRelevanceSearch, relevanceAnimalSearchSort, visibleAnimalSearchPages, searchAnimalText, changeAnimalConditions, activeAnimalFilterLabels, hasAnimalSearchConditions } from '../src/lib/animalSearch.ts';

test('검색어·필터·정렬·페이지를 URL로 왕복 복원한다', () => {
  const filters = { ...defaultAnimalSearch, keyword: '믹스 & 흰색 + #', species: 'DOG', breed: '믹스견', gender: 'UNKNOWN' as const, region: '경기도', city: '수원시', status: 'PROTECT' as const, minAge: 0, maxAge: 5, page: 2, sort: 'age,asc' };
  assert.deepEqual(readAnimalSearch(writeAnimalSearch(filters)), filters);
  const grouped = { ...defaultAnimalSearch, ageGroup: ['UNDER_ONE' as const, 'SEVEN_PLUS' as const], noticeEndWithinDays: 7 };
  assert.deepEqual(readAnimalSearch(writeAnimalSearch(grouped)), grouped);
  // "보호중인 동물만" 체크가 없어져 늘 보호중으로 찾는다. 예전에 공유된 status=ALL 주소나 다른 상태 값도 보호중으로 읽는다.
  assert.deepEqual(readAnimalSearch(new URLSearchParams('status=ALL&species=CAT')), { ...defaultAnimalSearch, species: 'CAT' });
  assert.deepEqual(readAnimalSearch(new URLSearchParams('status=ADOPTED')), defaultAnimalSearch);
  assert.equal(writeAnimalSearch({ ...defaultAnimalSearch, status: undefined, species: 'CAT' }).toString(), 'species=CAT');
});

test('나이 구간은 같은 이름을 반복하는 주소로 쓰고, 순서와 중복에 관계없이 같은 조건으로 읽는다', () => {
  const written = writeAnimalSearch({ ...defaultAnimalSearch, ageGroup: ['UNDER_ONE', 'SEVEN_PLUS'], noticeEndWithinDays: 7 });
  assert.deepEqual(written.getAll('ageGroup'), ['UNDER_ONE', 'SEVEN_PLUS']);
  assert.equal(written.get('noticeEndWithinDays'), '7');
  const read = readAnimalSearch(new URLSearchParams('ageGroup=SEVEN_PLUS&ageGroup=UNDER_ONE&ageGroup=SEVEN_PLUS'));
  assert.deepEqual(read.ageGroup, ['UNDER_ONE', 'SEVEN_PLUS']);
});
test('초기화 시 기본 URL로 돌아가며 잘못된 숫자와 정해진 값 밖의 종류, 성별, 중성화를 API 조건에 넣지 않는다', () => {
  assert.equal(writeAnimalSearch(defaultAnimalSearch).toString(), '');
  assert.deepEqual(readAnimalSearch(new URLSearchParams('page=-1&size=10000&minAge=NaN&maxAge=2.5&sort=bad')), defaultAnimalSearch);
  assert.deepEqual(readAnimalSearch(new URLSearchParams('ageGroup=OLD&ageGroup=&noticeEndWithinDays=31')), defaultAnimalSearch);
  assert.deepEqual(readAnimalSearch(new URLSearchParams('noticeEndWithinDays=0')), defaultAnimalSearch);
  assert.deepEqual(readAnimalSearch(new URLSearchParams('noticeEndWithinDays=7.5')), defaultAnimalSearch);
  // 그대로 보내면 API가 400을 돌려주고 화면은 다시 시도해도 풀리지 않는 오류 안내를 보인다.
  assert.deepEqual(readAnimalSearch(new URLSearchParams('species=XYZ&gender=XYZ&neuterStatus=XYZ')), defaultAnimalSearch);
  assert.deepEqual(readAnimalSearch(new URLSearchParams('species=dog&gender=female')), defaultAnimalSearch);
  assert.deepEqual(readAnimalSearch(new URLSearchParams('species=CAT&gender=FEMALE&neuterStatus=YES')), { ...defaultAnimalSearch, species: 'CAT', gender: 'FEMALE', neuterStatus: 'YES' });
});

test('기존 축약 지역 URL은 보호소 주소와 일치하는 정식 행정구역명으로 복원한다', () => {
  assert.equal(readAnimalSearch(new URLSearchParams('region=충북')).region, '충청북도');
  assert.equal(readAnimalSearch(new URLSearchParams('region=경남&city=사천시')).region, '경상남도');
  assert.equal(readAnimalSearch(new URLSearchParams('region=전라북도')).region, '전북특별자치도');
  assert.equal(writeAnimalSearch({ ...defaultAnimalSearch, region: '충북' }).get('region'), '충청북도');
});
test('상세의 목록 복귀 주소는 동물 검색 경로만 허용한다', () => {
  assert.equal(animalSearchReturnTo('/animals?keyword=믹스&page=2'), '/animals?keyword=믹스&page=2');
  for (const value of [undefined, '/mypage', '//example.com', 'https://example.com', '/animals/123']) assert.equal(animalSearchReturnTo(value), '/animals');
});

test('화면에는 검색 가능한 10,000건 범위의 페이지만 노출한다', () => {
  assert.equal(visibleAnimalSearchPages(2863, 20), 500);
  assert.equal(visibleAnimalSearchPages(500, 20), 500);
  assert.equal(visibleAnimalSearchPages(3, 20), 3);
});

test('초기 화면은 종료 동물을 제외하고 보호 중인 동물 20마리를 조회한다', () => {
  assert.equal(defaultAnimalSearch.status, 'PROTECT');
  assert.equal(defaultAnimalSearch.size, 20);
  assert.equal(writeAnimalSearch(defaultAnimalSearch).toString(), '');
  assert.deepEqual(readAnimalSearch(new URLSearchParams()), defaultAnimalSearch);
});

test('검색어를 새로 적용하면 관련도순을 기본으로 사용한다', () => {
  const applied = applyAnimalSearchFilters(defaultAnimalSearch, {
    ...defaultAnimalSearch,
    keyword: '  흰색 말티즈 오른쪽 귀 검정  ',
  });
  assert.equal(applied.keyword, '흰색 말티즈 오른쪽 귀 검정');
  assert.equal(applied.sort, relevanceAnimalSearchSort);
  assert.equal(applied.page, 0);
  assert.equal(readAnimalSearch(new URLSearchParams('keyword=말티즈')).sort, relevanceAnimalSearchSort);
});

test('품종을 새로 적용하면 관련도순을 사용하고 오타 수정 후에도 첫 페이지로 돌아간다', () => {
  const first = applyAnimalSearchFilters(defaultAnimalSearch, { ...defaultAnimalSearch, breed: '말티즈' });
  assert.equal(first.sort, relevanceAnimalSearchSort);
  assert.equal(first.page, 0);
  const corrected = applyAnimalSearchFilters({ ...first, page: 3 }, { ...first, breed: '마티즈', page: 3 });
  assert.equal(corrected.sort, relevanceAnimalSearchSort);
  assert.equal(corrected.page, 0);
  assert.equal(readAnimalSearch(new URLSearchParams('breed=마티즈')).sort, relevanceAnimalSearchSort);
});

test('공고번호만 검색하면 날짜순을 유지하고 관련도순을 노출하지 않는다', () => {
  const applied = applyAnimalSearchFilters(defaultAnimalSearch, {
    ...defaultAnimalSearch,
    noticeNo: '  경남-사천-2026-00027  ',
  });
  assert.equal(applied.noticeNo, '경남-사천-2026-00027');
  assert.equal(applied.sort, defaultAnimalSearch.sort);
  assert.equal(hasAnimalRelevanceSearch(applied), false);
  assert.equal(readAnimalSearch(new URLSearchParams('noticeNo=경남-사천-2026-00027&sort=relevance,desc')).sort, defaultAnimalSearch.sort);
});

test('공고번호 조회는 기존 특징·품종·지역·상태 조건과 분리한다', () => {
  const current = {
    ...defaultAnimalSearch,
    keyword: '흰색 털',
    breed: '말티즈',
    region: '서울',
    status: 'PROTECT' as const,
    sort: relevanceAnimalSearchSort,
  };
  const applied = applyAnimalSearchFilters(current, {
    ...current,
    keyword: undefined,
    noticeNo: ' 경남-사천-2026-00027 ',
  });
  assert.deepEqual(applied, {
    ...defaultAnimalSearch,
    status: undefined,
    noticeNo: '경남-사천-2026-00027',
    page: 0,
  });
  assert.deepEqual(readAnimalSearch(writeAnimalSearch(applied)), applied);
  assert.deepEqual(
    readAnimalSearch(new URLSearchParams('noticeNo=경남-사천-2026-00027&breed=말티즈&region=서울&status=PROTECT&sort=relevance,desc')),
    applied,
  );
});

test('공고번호 조회에서 특징 검색으로 돌아오면 기본 보호중 조건과 관련도순을 복원한다', () => {
  const noticeSearch = { ...defaultAnimalSearch, status: undefined, noticeNo: '경남-사천-2026-00027' };
  const applied = applyAnimalSearchFilters(noticeSearch, {
    ...defaultAnimalSearch,
    keyword: '한쪽 귀가 접힘',
    noticeNo: undefined,
  });
  assert.equal(applied.status, 'PROTECT');
  assert.equal(applied.sort, relevanceAnimalSearchSort);
});

test('같은 검색어에서 사용자가 고른 정렬은 유지하고 검색어를 지우면 관련도순을 해제한다', () => {
  const current = { ...defaultAnimalSearch, keyword: '말티즈', sort: 'createdAt,desc', page: 3 };
  assert.equal(applyAnimalSearchFilters(current, { ...current, species: 'DOG' }).sort, 'createdAt,desc');
  assert.equal(
    applyAnimalSearchFilters(
      { ...current, sort: relevanceAnimalSearchSort },
      { ...current, keyword: undefined, sort: relevanceAnimalSearchSort },
    ).sort,
    defaultAnimalSearch.sort,
  );
});

test('검색칸 글이 공고번호 모양이면 공고번호 조회로, 아니면 특징 검색으로 보낸다', () => {
  const current = { ...defaultAnimalSearch, species: 'DOG', keyword: '흰 털' };
  for (const noticeNo of ['경남-사천-2026-00027', '  경남-창원1-2026-00260 ', '서울-마포-2026-1']) {
    const next = applyAnimalSearchFilters(current, searchAnimalText(current, noticeNo));
    assert.equal(next.noticeNo, noticeNo.trim());
    assert.equal(next.keyword, undefined);
  }
  for (const keyword of ['푸들', '검은 털 흰 가슴 무늬', '경남 사천', '2026-00027', '경남-사천-2026-', '경남-사천-26-00027', 'gyeongnam-sacheon-2026-00027', '검은-흰-2026-점박이']) {
    const next = applyAnimalSearchFilters(current, searchAnimalText(current, keyword));
    assert.equal(next.noticeNo, undefined, keyword);
    assert.equal(next.keyword, keyword);
    assert.equal(next.species, 'DOG', keyword);
  }
  const cleared = applyAnimalSearchFilters(current, searchAnimalText(current, '   '));
  assert.equal(cleared.keyword, undefined);
  assert.equal(cleared.species, 'DOG');
});

test('공고번호 조회 중에 다른 검색어나 조건을 고르면 공고번호를 지우고 기본 조건 위에 적용한다', () => {
  const noticeSearch = readAnimalSearch(new URLSearchParams('noticeNo=경남-사천-2026-00027'));
  const byText = applyAnimalSearchFilters(noticeSearch, searchAnimalText(noticeSearch, '말티즈'));
  assert.equal(byText.noticeNo, undefined);
  assert.equal(byText.status, 'PROTECT');
  const byCondition = applyAnimalSearchFilters(noticeSearch, changeAnimalConditions(noticeSearch, { species: 'CAT' }));
  assert.equal(writeAnimalSearch(byCondition).toString(), new URLSearchParams({ species: 'CAT' }).toString());
});

test('나이 구간을 고르면 예전 주소의 최소, 최대 나이를 지우고 구간이 없으면 그대로 둔다', () => {
  const legacy = readAnimalSearch(new URLSearchParams('minAge=2&maxAge=5&page=3'));
  const grouped = applyAnimalSearchFilters(legacy, changeAnimalConditions(legacy, { ageGroup: ['ONE_TO_SIX'] }));
  assert.equal(grouped.minAge, undefined);
  assert.equal(grouped.maxAge, undefined);
  assert.deepEqual(grouped.ageGroup, ['ONE_TO_SIX']);
  assert.equal(grouped.page, 0);
  const kept = applyAnimalSearchFilters(legacy, changeAnimalConditions(legacy, { gender: 'FEMALE' }));
  assert.equal(kept.minAge, 2);
  assert.equal(kept.maxAge, 5);
  const emptyGroups = applyAnimalSearchFilters(legacy, changeAnimalConditions(legacy, { ageGroup: [] }));
  assert.equal(emptyGroups.ageGroup, undefined);
  assert.equal(emptyGroups.minAge, 2);
});

test('켜진 조건은 동물 종류를 빼고 하나씩 세며, 나이는 고른 구간 수와 관계없이 한 조건이다', () => {
  assert.deepEqual(activeAnimalFilterLabels({ ...defaultAnimalSearch, species: 'DOG' }), []);
  assert.deepEqual(activeAnimalFilterLabels({ ...defaultAnimalSearch, status: undefined }), []);
  assert.deepEqual(
    activeAnimalFilterLabels({ ...defaultAnimalSearch, region: '경기도', city: '수원시', gender: 'MALE', ageGroup: ['UNDER_ONE'], noticeEndWithinDays: 7 }),
    ['경기 수원시', '수컷', '1살 미만', '공고 7일'],
  );
  assert.deepEqual(activeAnimalFilterLabels({ ...defaultAnimalSearch, status: undefined, region: '세종특별자치시', ageGroup: ['UNDER_ONE', 'SEVEN_PLUS'] }), ['세종', '나이 2개']);
  assert.deepEqual(activeAnimalFilterLabels({ ...defaultAnimalSearch, status: undefined, breed: '푸들', minAge: 2, maxAge: 5, gender: 'UNKNOWN' }), ['성별 모름', '2~5살', '품종 푸들']);
  assert.deepEqual(activeAnimalFilterLabels({ ...defaultAnimalSearch, status: undefined, minAge: 3 }), ['3살 이상']);
  assert.deepEqual(activeAnimalFilterLabels({ ...defaultAnimalSearch, status: undefined, maxAge: 0 }), ['0살 이하']);
});

test('초기화는 검색어나 조건이 기본값과 다를 때만 필요하다', () => {
  assert.equal(hasAnimalSearchConditions(defaultAnimalSearch), false);
  assert.equal(hasAnimalSearchConditions({ ...defaultAnimalSearch, sort: 'age,asc', page: 4 }), false);
  for (const changed of [
    { keyword: '말티즈' }, { noticeNo: '경남-사천-2026-00027', status: undefined }, { species: 'ETC' }, { breed: '푸들' },
    { region: '경기도' }, { gender: 'FEMALE' as const }, { ageGroup: ['SEVEN_PLUS' as const] }, { minAge: 1 }, { maxAge: 3 },
    { noticeEndWithinDays: 7 },
  ]) assert.equal(hasAnimalSearchConditions({ ...defaultAnimalSearch, ...changed }), true, JSON.stringify(changed));
});

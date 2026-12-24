// Local-only API fixtures; no live account, API, or DB is used.
// 동물 카드의 발견일, 발견 장소, 등록일. 검색 카드는 발견 정보만, 보호소 상세의 카드는 발견일과 등록일을 함께 보인다.
async (page, origin) => {
  const checks = [], errors = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const shelter = { id: 1, careRegNo: '341393200900001', name: '시험 보호소', address: '서울특별시 예시구 보호로 12', organizationName: '서울특별시 예시구' };
  const base = {
    species: 'DOG', breed: '믹스견', gender: 'FEMALE', status: 'PROTECT', shelterId: 1, shelterName: shelter.name,
    imageUrl: '', noticeEndDate: '2026-01-05', createdAt: '2026-09-11T21:42:16',
  };
  const animals = [
    { ...base, id: 1, birthYear: 2026, age: 0, happenDate: '2026-01-06', happenPlace: '시장 앞', color: '흰색', weight: '1.5(Kg)', neuterStatus: 'NO', specialMark: '40일령 강아지', apmsNoticeNo: '시험-2026-00001' },
    { ...base, id: 2, birthYear: 2023, age: 3, happenDate: '2026-12-23', happenPlace: '시험동 아주 긴 이름의 아파트 단지 관리사무소 뒤편 놀이터 옆 주차장 입구 근처 화단', neuterStatus: 'UNKNOWN', apmsNoticeNo: '시험-2026-00002' },
    { ...base, id: 3, birthYear: 2023, age: 3, neuterStatus: 'UNKNOWN', apmsNoticeNo: '시험-2026-00003' },
  ];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/v1/**', route => {
    const path = route.request().url().replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    if (!path.startsWith('/api/v1/')) return route.continue();
    if (path === '/api/v1/animals') return route.fulfill({ json: { content: animals, totalElements: 3, totalPages: 1, number: 0, size: 20, first: true, last: true, empty: false } });
    if (path === '/api/v1/shelters/by-care-reg-no/341393200900001' || path === '/api/v1/shelters/1') return route.fulfill({ json: shelter });
    return route.fulfill({ json: [] });
  });
  await page.clock.setFixedTime(new Date('2026-12-24T09:00:00+09:00'));
  const lines = async id => (await page.locator(`main a[href="/animals/${id}"]`).innerText()).split('\n').map(line => line.trim());
  const has = (list, line, where) => assert(list.includes(line), `${where}: "${line}" 줄이 없음: ${list.join(' | ')}`);
  const without = (list, word, where) => assert(!list.some(line => line.includes(word)), `${where}: "${word}"이 보임: ${list.join(' | ')}`);

  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 844 });

    await page.goto(`${origin}/animals`);
    await page.locator('main a[href="/animals/3"]').waitFor();
    has(await lines(1), '발견일 2026.01.06 (352일 전)', `검색 ${width}`);
    has(await lines(1), '발견 장소 시장 앞', `검색 ${width}`);
    has(await lines(2), '발견일 2026.12.23 (1일 전)', `검색 ${width}`);
    without(await lines(3), '발견', `검색, 발견 정보 없음 ${width}`);
    without(await lines(1), '등록일', `검색 ${width}`);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `검색 가로 넘침 ${width}`);
    await page.screenshot({ path: `/tmp/pawbridge-found-search-${width}.png`, fullPage: true });
    checks.push(`검색 카드: 발견일과 발견 장소를 따로 보이고 없으면 숨김 / ${width}`);

    await page.goto(`${origin}/shelters/341393200900001`);
    await page.locator('main a[href="/animals/3"]').waitFor();
    has(await lines(1), '발견일 2026.01.06 (352일 전)', `보호소 ${width}`);
    has(await lines(1), '등록일 2026.09.11', `보호소 ${width}`);
    has(await lines(3), '등록일 2026.09.11', `보호소, 발견일 없음 ${width}`);
    without(await lines(3), '발견일', `보호소, 발견일 없음 ${width}`);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `보호소 가로 넘침 ${width}`);
    await page.getByTestId('shelter-animal-list').screenshot({ path: `/tmp/pawbridge-found-shelter-${width}.png` });
    checks.push(`보호소 카드: 발견일과 등록일을 함께 보임 / ${width}`);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return { passed: checks };
}

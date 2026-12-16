// 모의 API로 보호소 상세 운영시간 카드가 같은 시설을 모아 정한 값(publicHours)을 쓰고,
// 그 값이 없을 때 등록 건 원문(publicInformation)으로 돌아가지 않는지 본다. Figma 107 시안 ①·③④.
async (page, origin) => {
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  page.on('pageerror', error => pageErrors.push(error.message));
  const raw = { weekdayOpen: '00:00', weekdayClose: '24:00', weekendOpen: '09:00', weekendClose: '17:00', closedDays: '일요일+공휴일' };
  const shelters = {
    '341393200900001': { id: 43, careRegNo: '341393200900001', name: '한국야생동물보호협회', organizationName: '경기도 안산시', address: '경기도 안산시 상록구 청곡길 50', phone: '031-296-0124',
      publicInformation: raw,
      publicHours: { weekdayOpen: '10:00', weekdayClose: '17:00', weekendOpen: '09:00', weekendClose: '17:00', closedDays: ['일요일', '공휴일'], yearRound: false } },
    '341393200900002': { id: 44, careRegNo: '341393200900002', name: '원문만 있는 보호소', organizationName: '경기도 안산시', address: '경기도 안산시 단원구 예시로 1', phone: '031-000-0000',
      publicInformation: { ...raw, closedDays: '0' } },
  };
  await page.route('**/*', async route => {
    const parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(route.request().url());
    if (!parts) return route.abort('blockedbyclient');
    const hostname = parts[1], path = parts[2] || '/';
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') return route.fallback();
    if (!path.startsWith('/api/v1/')) return route.continue();
    const registration = /^\/api\/v1\/shelters\/by-care-reg-no\/(\d{15})$/.exec(path)?.[1];
    if (registration && shelters[registration]) return route.fulfill({ status: 200, json: shelters[registration] });
    if (path === '/api/v1/animals') return route.fulfill({ status: 200, json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 } });
    if (/^\/api\/v1\/shelters\/\d+\/observations$/.test(path)) return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 503, json: { message: '모의 응답 없음' } });
  });
  const rows = async () => {
    const card = page.locator('section[aria-labelledby="shelter-hours"]');
    await card.locator('dl').waitFor();
    const read = label => card.locator('dl > div').filter({ has: page.locator('dt', { hasText: label }) }).locator('dd').innerText();
    return { weekday: await read('평일'), weekend: await read('주말'), closedDays: await read('휴무일'), text: await card.innerText() };
  };

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(origin + '/shelters/341393200900001');
  let card = await rows();
  assert(card.weekday === '10:00 – 17:00', 'publicHours-weekday: ' + card.weekday);
  assert(card.weekend === '09:00 – 17:00', 'publicHours-weekend: ' + card.weekend);
  assert(card.closedDays === '일요일, 공휴일', 'publicHours-closedDays: ' + card.closedDays);
  assert(!card.text.includes('24:00') && !card.text.includes('+'), 'raw-not-shown: ' + card.text);
  await page.locator('section[aria-labelledby="shelter-hours"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '/tmp/pawbridge-shelter-hours-1920.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: '/tmp/pawbridge-shelter-hours-390.png', fullPage: true });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no-horizontal-overflow-390');

  await page.goto(origin + '/shelters/341393200900002');
  card = await rows();
  const none = '등록된 정보가 없어요';
  assert(card.weekday === none && card.weekend === none && card.closedDays === none, 'no-publicHours-no-raw-fallback: ' + JSON.stringify(card));

  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return { checks };
}

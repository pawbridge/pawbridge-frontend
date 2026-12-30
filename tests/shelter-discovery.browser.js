// playwright-cli run-code --filename=tests/shelter-discovery.browser.js
// Only mock API responses. No real account or application mutations.
async (page, origin) => {
  await page.unroute('**/api/v1/**');
  const requests = [];
  let mode = 'normal';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const before = new Date(`${today}T00:00:00Z`); before.setUTCDate(before.getUTCDate() - 29);
  const from = before.toISOString().slice(0, 10);
  const sample = { id: 1, careRegNo: '311100000000001', name: '마포 동물보호센터', address: '서울특별시 마포구', phone: '02-1234-5678', protectedCount: 12,
    animals: [1,2,3].map(id => ({ id, breed: id === 2 ? '한국 고양이' : '믹스견', species: 'DOG', gender: 'MALE', birthYear: 2024, imageUrl: null, happenDate: today })) };
  // 이름·지역에 맞지만 선택한 기간에 접수된 보호중 동물이 없는 보호소. 백엔드는 0마리로 목록 뒤에 둔다.
  const zero = { id: 3, careRegNo: '311100000000003', name: '가람 동물병원', address: '광주광역시 북구', phone: null, protectedCount: 0, animals: [] };
  const paged = (content, count = content.length) => ({ content, totalElements: count, totalPages: count > 12 ? 2 : 1, number: 0, size: 12 });
  await page.route('**/api/v1/**', async route => {
    const path = route.request().url().replace(/^https?:\/\/[^/]+/, '');
    const url = { pathname: path.split('?')[0], search: path.includes('?') ? '?' + path.split('?')[1] : '' };
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    requests.push(url.pathname + url.search);
    if (route.request().method() !== 'GET') throw Error('Unexpected mutation');
    if (url.pathname === '/api/v1/shelters/discovery') return route.fulfill({ status: mode === 'error' ? 500 : 200, json: mode === 'error' ? {} : paged(mode === 'empty' ? [] : [sample, { ...sample, id: 2, name: '강동 동물보호센터', protectedCount: 8 }, zero], mode === 'empty' ? 0 : 14) });
    if (url.pathname.endsWith('/observations')) return route.fulfill({ json: [{ date: from, observedAt: `${from}T04:00:00+09:00`, protectedCount: 12 }, { date: today, observedAt: `${today}T04:00:00+09:00`, protectedCount: 0 }] });
    if (url.pathname === '/api/v1/shelters/1') return route.fulfill({ json: sample });
    if (url.pathname === `/api/v1/shelters/by-care-reg-no/${sample.careRegNo}`) return route.fulfill({ json: sample });
    if (/^\/api\/v1\/animals\/\d+\/similar$/.test(url.pathname)) return route.fulfill({ json: [] });
    if (/^\/api\/v1\/animals\/\d+$/.test(url.pathname)) {
      const id = Number(url.pathname.split('/').at(-1));
      const preview = sample.animals.find(animal => animal.id === id);
      return route.fulfill({ json: { ...preview, status: 'PROTECT', shelterId: 1, shelterName: sample.name, careRegNo: sample.careRegNo } });
    }
    if (url.pathname === '/api/v1/animals') return route.fulfill({ json: paged(sample.animals.map(a => ({ ...a, status: 'PROTECT', shelterId: 1, shelterName: sample.name, apmsNoticeNo: '서울-마포-2026-00001' }))) });
    return route.fulfill({ json: {} });
  });
  // 고른 버튼의 체크 표시가 라이트와 다크 모두 버튼 바탕에서 3:1 이상으로 보이는지, 화면에 그려진 점의 색으로 잰다.
  const checkMark = async (label, button) => {
    for (const dark of [false, true]) {
      await page.evaluate(on => document.documentElement.classList.toggle('dark', on), dark);
      await page.waitForTimeout(350); // 색 전환이 끝난 뒤에 잰다.
      const shot = (await button.locator('img, svg').first().screenshot()).toString('base64');
      const ratio = await page.evaluate(async data => {
        const bytes = Uint8Array.from(atob(data), letter => letter.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height });
        const context = canvas.getContext('2d'); context.drawImage(bitmap, 0, 0);
        const dots = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        const lum = at => [0, 1, 2].map(i => { const v = dots[at + i] / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        const back = lum(0); let best = 1;
        for (let at = 0; at < dots.length; at += 4) { const fore = lum(at); best = Math.max(best, (Math.max(fore, back) + .05) / (Math.min(fore, back) + .05)); }
        return best;
      }, shot);
      if (ratio < 3) throw new Error(`${label}: check mark is ${ratio.toFixed(2)}:1 in ${dark ? 'dark' : 'light'} mode`);
    }
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/shelters`);
  await page.getByRole('heading', { name: sample.name, exact: true }).waitFor();
  await page.getByText('보호중 동물 많은 순', { exact: false }).waitFor();
  if (requests.some(url => url.includes('/observations'))) throw Error('History eagerly fetched');
  // 0마리 보호소 카드는 미리보기를 약속하지 않고, 기간 안에 보호중 동물이 없다고 알린다. 상세와 보호 현황으로는 갈 수 있다.
  const zeroCard = page.locator('article', { has: page.getByRole('heading', { name: zero.name, exact: true }) });
  await zeroCard.getByText('선택한 기간에 접수된 보호중 동물이 없어요.', { exact: true }).waitFor();
  if (await zeroCard.getByText(/최근 동물 3마리/).count()) throw Error('Zero shelter still promises a preview');
  if (await zeroCard.getByLabel(/동물 미리보기/).count()) throw Error('Zero shelter still draws the preview area');
  await zeroCard.getByRole('link', { name: '보호소 상세 보기 →' }).waitFor();
  await zeroCard.getByRole('button', { name: '보호 현황 펼치기 +' }).waitFor();
  // 미리보기 카드가 좁아지는 태블릿 폭에서도 접수일은 숫자 중간에서 꺾이지 않는다.
  await page.setViewportSize({ width: 820, height: 1180 });
  const intakeLines = await page.getByText(`접수 ${today}`, { exact: true }).first().evaluate((node, date) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const start = walker.currentNode.data.indexOf(date);
      if (start < 0) continue;
      const range = document.createRange(); range.setStart(walker.currentNode, start); range.setEnd(walker.currentNode, start + date.length);
      return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size;
    }
    return 0;
  }, today);
  if (intakeLines !== 1) throw Error(`Intake date is split into ${intakeLines} lines at 820px`);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: '보호 현황 펼치기 +' }).first().click();
  await page.getByRole('img', { name: /최근 30일 일별/ }).waitFor();
  // 그래프 위 수치: 처음에는 마지막 기록일(오늘 0마리), 첫날 칸에 마우스를 올리면 그날(12마리)로 바뀐다.
  await page.getByText(/보호중 0마리$/).first().waitFor();
  await page.locator('svg[role="img"]:visible rect[fill="transparent"]').first().hover();
  await page.getByText(/보호중 12마리$/).first().waitFor();
  // 그래프 글자(세로축 수치 3개, 날짜 3개, 기록 없는 28일의 대시)는 라이트와 다크 모두 4.5:1 이상이어야 한다.
  const chartText = page.locator('svg[role="img"]:visible text');
  if (await chartText.count() !== 34) throw Error(`Chart text count: ${await chartText.count()}`);
  for (const dark of [false, true]) {
    await page.evaluate(on => document.documentElement.classList.toggle('dark', on), dark);
    await page.waitForTimeout(350); // 색 전환이 끝난 뒤에 잰다.
    const faint = (await chartText.evaluateAll(all => all.map(el => {
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = a => a.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      let back = [255, 255, 255]; const chain = []; for (let e = el.parentElement; e; e = e.parentElement) chain.unshift(e);
      for (const e of chain) { const c = rgb(getComputedStyle(e).backgroundColor), a = c[3] ?? 1; if (c.length >= 3) back = c.slice(0, 3).map((v, i) => v * a + back[i] * (1 - a)); }
      const fore = rgb(getComputedStyle(el).fill);
      return [el.textContent, (Math.max(lum(fore), lum(back)) + .05) / (Math.min(lum(fore), lum(back)) + .05)];
    }))).filter(([, value]) => value < 4.5).map(([text, value]) => `${text} ${value.toFixed(2)}`);
    if (faint.length) throw Error(`Chart text below 4.5:1 in ${dark ? 'dark' : 'light'} mode: ${faint.join(', ')}`);
  }
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  // The toggle for the daily numbers was renamed from '날짜별 수치와 관측 시각 보기'.
  await page.getByText('날짜별 마릿수 보기', { exact: true }).click();
  if (!(await page.getByRole('cell', { name: '기록 없음', exact: true }).count())) throw Error('Missing days were fabricated');
  await page.getByRole('cell', { name: '0마리', exact: true }).waitFor();
  await page.screenshot({ path: '/tmp/pawbridge-shelter-desktop.png', fullPage: true });
  await page.getByRole('button', { name: '2페이지', exact: true }).click();
  await page.waitForURL('**page=1**');
  // Since b9bf345 the shelter card links to the shelter detail page, which lists that shelter's animals; the
  // list request must carry the shelter. The shelter-scoped /animals search is checked below.
  await page.getByRole('link', { name: '보호소 상세 보기 →' }).first().click();
  await page.getByRole('heading', { level: 1, name: sample.name, exact: true }).waitFor();
  // 돌아갈 화면은 state로 넘긴다. 주소에 ?returnTo=가 붙으면 구글이 같은 보호소를 출발 화면마다 따로 수집한다.
  if (new URL(page.url()).search) throw Error(`Return path leaked into URL: ${new URL(page.url()).search}`);
  await page.getByRole('heading', { name: '보호 중인 동물', exact: true }).waitFor();
  await page.getByTestId('shelter-animal-list').waitFor();
  await checkMark('Shelter animal species', page.getByRole('group', { name: '동물 종류 선택' }).locator('[aria-pressed="true"]'));
  const animalRequest = [...requests].reverse().find(url => url.startsWith('/api/v1/animals?') && !url.includes('size=1&') && !url.endsWith('size=1'));
  const animalParams = Object.fromEntries(animalRequest.split('?')[1].split('&').map(part => part.split('=').map(decodeURIComponent)));
  for (const [key, value] of [['shelterId', '1'], ['status', 'PROTECT']]) if (animalParams[key] !== value) throw Error(`Lost API context: ${key}`);
  await page.screenshot({ path: '/tmp/pawbridge-shelter-detail-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Mobile detail overflow');
  await page.screenshot({ path: '/tmp/pawbridge-shelter-detail-mobile.png', fullPage: true });
  await page.getByRole('link', { name: '← 보호소 목록으로 돌아가기' }).click();
  if (!page.url().includes('page=1')) throw Error('Lost shelter page on return');
  // The shelter-scoped search (shelter + intake dates) is still reached from a preview animal: its detail page
  // returns to that search through '동물 목록으로'.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator(`a[href="/animals/${sample.animals[0].id}"]`).first().click();
  // 동물 상세 → 보호소 상세 → '동물 상세로 돌아가기'도 주소에 출발 화면을 넣지 않고 왕복한다.
  await page.getByRole('link', { name: '보호소 상세 보기', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: sample.name, exact: true }).waitFor();
  if (new URL(page.url()).pathname !== `/shelters/${sample.careRegNo}` || new URL(page.url()).search) throw Error(`Shelter link from animal: ${new URL(page.url()).pathname}${new URL(page.url()).search}`);
  await page.getByRole('link', { name: '← 동물 상세로 돌아가기' }).click();
  await page.waitForURL(`**/animals/${sample.animals[0].id}`);
  await page.getByRole('button', { name: '동물 목록으로', exact: true }).click();
  await page.getByRole('heading', { name: '이 보호소의 동물을 만나보세요' }).waitFor();
  await page.getByRole('heading', { name: /검색 결과 3마리/ }).waitFor();
  const searchRequest = [...requests].reverse().find(url => url.startsWith('/api/v1/animals?') && url.includes('intakeFrom='));
  if (!searchRequest) throw Error('Shelter search request missing');
  const searchParams = Object.fromEntries(searchRequest.split('?')[1].split('&').map(part => part.split('=').map(decodeURIComponent)));
  for (const [key, value] of [['shelterId', '1'], ['intakeFrom', from], ['intakeTo', today], ['status', 'PROTECT']]) {
    if (searchParams[key] !== value) throw Error(`Lost search API context: ${key}`);
  }
  // 보호중 체크는 없앴다. 보호소 문맥도 위 API 조건처럼 늘 보호중으로 찾는다.
  if (await page.getByRole('checkbox', { name: '보호중인 동물만' }).count()) throw Error('Protection checkbox is still shown');
  await page.screenshot({ path: '/tmp/pawbridge-shelter-search-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Mobile search overflow');
  await page.screenshot({ path: '/tmp/pawbridge-shelter-search-mobile.png', fullPage: true });
  await page.getByRole('button', { name: /^필터/ }).click();
  const filterSheet = page.getByRole('dialog', { name: '필터' });
  await filterSheet.waitFor();
  if (await filterSheet.getByRole('checkbox', { name: '보호중인 동물만' }).count()) throw Error('Protection checkbox is still shown in the filter sheet');
  await page.keyboard.press('Escape');
  await filterSheet.waitFor({ state: 'hidden' });
  await page.getByRole('link', { name: '← 보호소 목록으로' }).click();
  if (!page.url().includes('page=1')) throw Error('Lost shelter page on return from search');
  await page.getByRole('heading', { name: sample.name, exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '보호 현황 펼치기 +' }).first().click();
  await page.getByRole('img', { name: /최근 30일 일별/ }).waitFor();
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Mobile overflow');
  await page.screenshot({ path: '/tmp/pawbridge-shelter-mobile.png', fullPage: true });
  await page.getByRole('button', { name: '직접 선택', exact: true }).click();
  await page.getByLabel('접수 시작일', { exact: true }).fill('2026-09-10');
  await page.getByLabel('접수 종료일', { exact: true }).fill('2026-09-01');
  await page.getByRole('button', { name: '검색', exact: true }).click();
  await page.getByRole('alert').waitFor();
  mode = 'empty'; await page.goto(`${origin}/shelters?keyword=${encodeURIComponent('가나다라')}`);
  await page.getByRole('heading', { name: '조건에 맞는 보호소가 없어요' }).waitFor();
  // 접수일은 보호소가 나오는지에 영향을 주지 않으므로, 빈 결과 안내는 기간을 넓히라고 하지 않고 전체 조건 초기화를 건넨다.
  const emptyBox = page.locator('div', { has: page.getByRole('heading', { name: '조건에 맞는 보호소가 없어요' }) }).last();
  await emptyBox.getByRole('button', { name: '검색 조건 초기화', exact: true }).click();
  await page.waitForURL(url => !new URL(url).searchParams.get('keyword'));
  mode = 'error'; await page.reload();
  await page.getByRole('heading', { name: '보호소를 불러오지 못했어요' }).waitFor();
  mode = 'normal'; await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  await page.getByRole('heading', { name: sample.name, exact: true }).waitFor();
  return { passed: ['desktop', 'zero-shelter-card', 'empty-reset', 'mobile-no-overflow', 'lazy-history', 'intake-date-one-line', 'chart-text-contrast', 'species-check-mark', 'missing-vs-zero', 'detail-animal-api-context', 'search-animal-api-date-contract', 'list-return', 'shelter-url-without-return', 'animal-shelter-round-trip', 'invalid-range', 'empty', 'error-retry'], requests: requests.length };
}

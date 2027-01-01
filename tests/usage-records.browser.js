// 실제 브라우저의 누름, 화면 이동, 가려짐, 쿠키로 이용 기록이 나가는지 본다. 서버는 합성 응답이다.
// 무엇을 남길지의 규칙은 usageRecords.test.ts가 확인하고, 여기서는 브라우저 신호와 전송만 확인한다.
async (browser, fixture) => {
  const checks = [];
  const assert = (ok, name) => { if (!ok) throw new Error(name); checks.push(name); console.log('PASS: ' + name); };
  const animal = { id: 1187, breed: '푸들', name: '누름시험', species: 'DOG', status: 'PROTECT', shelter: { name: '시험보호소', phone: '02-123-4567' } };

  async function open(path, { status = () => 204, storage, hidden } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, userAgent: 'Mozilla/5.0 Chrome/159.0.0.0 Safari/537.36' });
    const batches = [], calls = [];
    if (storage) await ctx.addInitScript(value => localStorage.setItem('auth-storage', JSON.stringify(value)), storage);
    if (hidden) await ctx.addInitScript(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' }));
    await ctx.route(url => url.origin === fixture.origin && /^\/(api\/v1|site-api)\//.test(url.pathname), async route => {
      const request = route.request(), { pathname } = new URL(request.url());
      if (pathname.startsWith('/site-api/')) {
        calls.push(pathname);
        if (pathname === '/site-api/visits/today') return route.fulfill({ status: 200, json: { data: { date: '2026-12-31', count: 1 } } });
        if (pathname !== '/site-api/usage-records') return route.fulfill({ status: 204 });
        const reply = status(batches.length);
        batches.push({ headers: await request.allHeaders(), ...JSON.parse(request.postData()) });
        return route.fulfill({ status: reply });
      }
      if (/\/animals\/1187$/.test(pathname)) return route.fulfill({ json: { code: 200, data: animal } });
      if (/\/animals$/.test(pathname)) return route.fulfill({ json: { content: [animal], totalElements: 42, totalPages: 3, number: 0, size: 20 } });
      return route.fulfill({ json: { code: 200, data: [] } });
    });
    const page = await ctx.newPage();
    await page.goto(fixture.origin + path);
    const items = () => batches.flatMap(batch => batch.items);
    const until = async (found, name) => {
      const end = Date.now() + 12_000;
      while (!found()) { if (Date.now() > end) throw new Error('기다렸지만 오지 않음: ' + name); await page.waitForTimeout(100); }
    };
    return { ctx, page, batches, calls, items, until };
  }

  {
    const { ctx, page, batches, items, until } = await open('/animals?keyword=' + encodeURIComponent('푸들'));
    await page.getByRole('heading', { name: /42마리/ }).waitFor();
    // 누름을 가로막는 화면 코드가 있어도 남아야 한다.
    await page.evaluate(() => {
      const button = document.createElement('button');
      button.textContent = '비밀 닉네임'; button.id = 'stopped';
      button.addEventListener('click', event => event.stopPropagation());
      document.body.append(button);
    });
    await page.locator('#stopped').click();
    await page.locator('h1').first().click();
    await page.locator('a[href^="/animals/1187"]').first().click();
    await page.getByRole('button', { name: '공유하기' }).waitFor();
    await page.locator('a[href^="tel:"]').first().evaluate(link => { link.addEventListener('click', event => event.preventDefault()); link.click(); });
    await until(() => items().some(item => item.name === 'call'), '전화 누름');
    const all = items(), clicks = all.filter(item => item.action === 'CLICK');
    assert(all[0].action === 'PAGE_VIEW' && all[0].page === '/animals', '첫 화면이 열린 것부터 남는다');
    assert(all.some(item => item.action === 'SEARCH' && item.searchText === '푸들' && item.detail.resultCount === 42), '검색어와 결과 수가 남는다');
    assert(clicks.length === 3 && clicks[0].name === undefined, '누름을 막는 버튼도 남고, 버튼이 아닌 글자를 누른 것은 남지 않는다');
    assert(clicks[1].detail.to === '/animals/:id' && clicks[1].targetId === '1187', '링크는 어느 동물로 갔는지 남는다');
    assert(clicks[2].name === 'call' && clicks[2].targetId === '1187', '전화를 누르면 어느 동물인지 남는다');
    const leave = all.find(item => item.action === 'PAGE_LEAVE');
    assert(leave.page === '/animals' && leave.detail.moved === true && leave.pageId === all[0].pageId, '떠난 화면의 이름으로 머문 시간이 남는다');
    const sent = JSON.stringify(batches.map(batch => batch.items));
    assert(!/비밀 닉네임|누름시험|시험보호소|123-4567/.test(sent), '버튼 글자, 동물 이름, 전화번호는 보내지 않는다');

    const before = batches.length;
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await until(() => batches.length > before, '떠날 때 전송');
    assert(batches.at(-1).items.some(item => item.action === 'PAGE_LEAVE' && item.page === '/animals/:id'), '페이지를 떠나는 순간에도 머문 시간을 보낸다');
    assert(batches.every(batch => batch.automation === true), '자동 조종 브라우저라고 밝힌다');
    assert(batches.every(batch => batch.headers.referer === fixture.origin + '/' && batch.headers.origin === fixture.origin), '보던 주소(검색어, 번호)를 요청에 싣지 않는다');
    assert(batches.every(batch => !batch.headers.authorization), '로그인하지 않으면 토큰이 없다');
    await ctx.close();
  }
  {
    const storage = { state: { user: { userId: 7, role: 'ROLE_USER', nickname: '회원' }, accessToken: 'synthetic-token' }, version: 0 };
    const { ctx, batches, calls, until } = await open('/shelters', { storage, status: count => count === 0 ? 409 : 204 });
    await until(() => batches.length >= 2, '쿠키를 받은 뒤 다시 전송');
    assert(calls.includes('/site-api/visits/identity') && JSON.stringify(batches[0].items) === JSON.stringify(batches[1].items),
      '쿠키가 없다고 하면 받은 뒤 같은 기록을 한 번 더 보낸다');
    assert(batches.every(batch => batch.headers.authorization === 'Bearer synthetic-token') && !JSON.stringify(batches[1].items).includes('회원'), '로그인하면 토큰만 붙이고 본문에 회원 정보를 넣지 않는다');
    await ctx.close();
  }
  {
    const { ctx, page, batches, until } = await open('/shelters', { status: () => 403 });
    await until(() => batches.length === 1, '첫 전송');
    await page.locator('a[href="/animals"]').first().click();
    await page.waitForTimeout(6000);
    assert(batches.length === 1, '서버가 받지 않으면 더 보내지 않는다');
    await ctx.close();
  }
  const admin = { state: { user: { userId: 1, role: 'ROLE_ADMIN', nickname: '관리자' }, accessToken: 'synthetic-token' }, version: 0 };
  const [asAdmin, blocked, behind] = await Promise.all([open('/animals', { storage: admin }), open('/animals', { status: () => 409 }), open('/animals', { hidden: true })]);
  await behind.page.waitForTimeout(1500);
  // 그림이 늦게 뜨는 화면에서는 pageshow가 수집을 시작한 뒤에 온다.
  await behind.page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await behind.page.waitForTimeout(1200);
  await behind.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await behind.until(() => behind.items().length > 0, '보이지 않는 탭의 전송');
  await blocked.until(() => blocked.batches.length === 2, '쿠키를 받은 뒤 다시 전송');
  await Promise.all([asAdmin, blocked].map(({ page }) => page.locator('a[href="/shelters"]').first().click()));
  await asAdmin.page.waitForTimeout(6000);
  assert(asAdmin.batches.length === 0, '관리자로 로그인하면 남기지 않는다');
  assert(blocked.batches.length === 2, '쿠키를 막은 브라우저에서는 한 번 더 해 보고 그만 보낸다');
  assert(!behind.items().some(item => item.action === 'PAGE_LEAVE'), '보이지 않는 탭에 열어만 둔 화면은 머문 시간을 남기지 않는다');
  await Promise.all([asAdmin.ctx.close(), blocked.ctx.close(), behind.ctx.close()]);
  return checks;
};

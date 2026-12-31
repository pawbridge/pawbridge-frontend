// Error boundaries on mocked data: a screen that throws while drawing shows a guidance card instead of a blank page.
// Inside SiteLayout and AdminLayout the surrounding frame stays and moving to another address draws again;
// anything outside them (here the site header) reaches the top-level boundary, which shows the same card on its own.
// A screen file that fails to download (an old name after a deploy) reloads the page once; the top-level card reloads on browser Back.
// If the start file itself fails, the app never runs: the page says so, tries again by itself, and stops after a while with a button.
async (page, origin) => {
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  // skus must be an array; a string makes the product screen throw while drawing.
  const brokenProduct = { productId: 1, name: '검수 상품 1', description: '검수용 상품', imageUrl: '', status: 'ACTIVE', skus: 'broken' };
  // content must be an array; a string makes the admin member screen throw while drawing.
  const brokenMembers = { code: 200, data: { content: 'broken', totalElements: 1, totalPages: 1, number: 0, size: 1000 } };
  const admin = { state: { user: { id: 99, name: '관리자', email: 'admin@example.invalid', role: 'ROLE_ADMIN' }, accessToken: 'synthetic-local-token', refreshToken: null }, version: 0 };
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(request.url());
    if (!parts) return route.abort('blockedbyclient');
    const hostname = parts[1], path = parts[2] || '/';
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') return route.fallback();
    if (!path.startsWith('/api/v1/') || !['xhr', 'fetch'].includes(request.resourceType())) return route.continue();
    if (path === '/api/v1/products/1') return route.fulfill({ json: brokenProduct });
    if (path === '/api/v1/admin/users') return route.fulfill({ json: brokenMembers });
    // Other APIs fail like a server error, which screens handle on their own (no thrown render).
    return route.fulfill({ status: 503, json: { message: '모의 응답 없음' } });
  });
  const card = () => page.getByRole('alert').filter({ hasText: '화면을 표시하지 못했습니다' });
  const banners = () => page.getByRole('banner').count();
  const footers = () => page.getByRole('contentinfo').count();
  await page.goto(origin + '/terms');
  await page.evaluate(() => localStorage.clear());
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    // Inside SiteLayout: the card takes the page area, the header and footer stay.
    await page.goto(origin + '/products/1');
    await card().waitFor();
    assert(await page.getByRole('main').getByRole('alert').count() === 1, `site-card-in-main-${width}`);
    assert(await banners() === 1 && await footers() === 1, `site-card-keeps-layout-${width}`);
    // Moving to another address inside the app clears the error and draws the new screen.
    await page.getByRole('contentinfo').getByRole('link', { name: '이용약관', exact: true }).click();
    await page.waitForURL('**/terms');
    // The card title is an h1 too, so wait for the terms title by name.
    await page.getByRole('heading', { level: 1, name: '이용약관' }).waitFor();
    assert(await card().count() === 0, `site-card-cleared-on-move-${width}`);
    // Back to the broken screen shows the card again.
    await page.goBack();
    await page.waitForURL('**/products/1');
    await card().waitFor();
    assert(await banners() === 1, `site-card-again-after-back-${width}`);
  }
  // "새로고침" reloads the whole page.
  await page.evaluate(() => { window.reloadProbe = 'before'; });
  await Promise.all([page.waitForEvent('load'), card().getByRole('button', { name: '새로고침', exact: true }).click()]);
  await card().waitFor();
  assert(await page.evaluate(() => window.reloadProbe) === undefined, 'reload-button-reloads');
  // A screen whose code cannot be downloaded (an old file name after a deploy) reloads the page once,
  // which picks up the new file names and draws the screen.
  const privacyLink = () => page.getByRole('contentinfo').getByRole('link', { name: '개인정보처리방침', exact: true });
  await page.goto(origin + '/terms');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.evaluate(() => { sessionStorage.clear(); window.reloadProbe = 'before'; });
  await page.route('**/assets/Privacy-*.js', route => route.abort('failed'), { times: 1 });
  await Promise.all([page.waitForEvent('load'), privacyLink().click()]);
  await page.getByRole('heading', { level: 1, name: '개인정보처리방침' }).waitFor();
  assert(await page.evaluate(() => window.reloadProbe) === undefined && await card().count() === 0, 'chunk-failure-reloads-once');
  // If the file still fails right after that reload, it does not reload again and shows the card in the page area.
  await page.route('**/assets/Privacy-*.js', route => route.abort('failed'));
  await page.goto(origin + '/terms');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.evaluate(() => { window.reloadProbe = 'before'; });
  await privacyLink().click();
  await page.waitForURL('**/privacy');
  await card().waitFor();
  assert(await page.evaluate(() => window.reloadProbe) === 'before', 'chunk-failure-no-reload-loop');
  assert(await banners() === 1 && await footers() === 1, 'chunk-failure-card-keeps-layout');
  await page.unroute('**/assets/Privacy-*.js');
  // Admin screens: the card takes the admin page area, the admin sidebar and top bar stay.
  await page.evaluate(value => localStorage.setItem('auth-storage', value), JSON.stringify(admin));
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto(origin + '/admin/users');
    await card().waitFor();
    assert(await page.getByRole('main').getByRole('alert').count() === 1, `admin-card-in-main-${width}`);
    assert(await page.getByRole('link', { name: '메인페이지', exact: true }).isVisible(), `admin-card-keeps-top-bar-${width}`);
    assert(await banners() === 1, `admin-card-keeps-admin-header-${width}`);
  }
  // Moving with the admin menu clears the error and draws the new screen.
  await page.setViewportSize({ width: 1920, height: 1080 });
  assert(await page.getByRole('navigation', { name: '관리자 메뉴' }).isVisible(), 'admin-card-keeps-sidebar');
  await page.getByRole('navigation', { name: '관리자 메뉴' }).getByRole('link', { name: '대시보드', exact: true }).click();
  await page.waitForURL('**/admin/dashboard');
  await page.getByRole('heading', { level: 1, name: '대시보드' }).waitFor();
  assert(await card().count() === 0, 'admin-card-cleared-on-move');
  // Outside both layouts: a header that throws (a stored user name that is not text) reaches the top-level boundary.
  const brokenMember = { state: { user: { id: 7, name: { broken: true }, email: 'member@example.invalid', role: 'ROLE_USER' }, accessToken: 'synthetic-local-token', refreshToken: null }, version: 0 };
  await page.evaluate(value => localStorage.setItem('auth-storage', value), JSON.stringify(brokenMember));
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto(origin + '/terms');
    await card().waitFor();
    assert(await banners() === 0 && await footers() === 0, `root-card-alone-${width}`);
  }
  // The top-level card sits outside the router, so browser Back loads the previous address again
  // instead of changing only the address and keeping the card.
  // pushState stands in for an in-app move made before the error; the stored user is repaired so the reload can draw.
  await page.evaluate(() => history.pushState(null, '', '/privacy'));
  await page.evaluate(() => localStorage.clear());
  await page.goBack();
  await page.waitForURL('**/terms');
  await page.getByRole('heading', { level: 1, name: '이용약관' }).waitFor();
  assert(await card().count() === 0 && await banners() === 1, 'root-card-back-loads-previous-address');
  // "홈으로" loads the app again from the home page.
  await page.evaluate(value => localStorage.setItem('auth-storage', value), JSON.stringify(brokenMember));
  await page.goto(origin + '/terms');
  await card().waitFor();
  await page.evaluate(() => localStorage.clear());
  await card().getByRole('link', { name: '홈으로', exact: true }).click();
  await page.waitForURL(origin + '/');
  await page.getByRole('banner').waitFor();
  assert(await card().count() === 0, 'home-link-leaves-error');
  // The start file (assets/index-*.js) is missing right after a deploy. The server answers a missing file with an HTML 404.
  await page.evaluate(() => sessionStorage.clear());
  let missing = 0, requests = 0;
  await page.route('**/assets/index-*.js', route => {
    requests += 1;
    return missing-- > 0 ? route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html>' }) : route.continue();
  });
  const terms = () => page.getByRole('heading', { level: 1, name: '이용약관' });
  const waiting = () => page.getByRole('status').filter({ hasText: '화면을 불러오고 있습니다' });
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 1080 });
    missing = 2; // Still missing after the first reload: new files take a while to reach every server.
    await page.goto(origin + '/terms');
    await waiting().waitFor({ timeout: 5000 }).catch(() => { throw new Error(`start-file-failure-blank-${width}: the page stays blank`); });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `start-file-failure-no-overflow-${width}`);
    await terms().waitFor({ timeout: 15000 });
    assert(await waiting().count() === 0 && await card().count() === 0, `start-file-failure-recovers-${width}`);
  }
  // It gives up when the file never comes, instead of reloading forever. The button starts over.
  await page.clock.install();
  missing = Infinity;
  await page.goto(origin + '/terms');
  let reloads = 0;
  for (; reloads < 20; reloads += 1) {
    await waiting().or(card()).waitFor();
    if (await card().count()) break;
    const seen = requests;
    await page.clock.fastForward(60_000);
    for (let tick = 0; requests === seen && tick < 100; tick += 1) await new Promise(resolve => setTimeout(resolve, 50));
  }
  // The attempts used before the app last started must not count here.
  assert(reloads >= 5 && reloads < 20, `start-file-failure-gives-up: ${reloads} reloads`);
  const stopped = requests;
  await page.clock.fastForward(600_000);
  await page.waitForTimeout(300);
  assert(requests === stopped, 'start-file-failure-no-reload-loop');
  missing = 1;
  await card().getByRole('button', { name: '새로고침', exact: true }).click();
  await terms().waitFor({ timeout: 15000 }).catch(async () => { await page.clock.fastForward(60_000); await terms().waitFor(); });
  assert(await card().count() === 0, 'start-file-failure-button-starts-over');
  // Without a place to count attempts it cannot stop a loop, so it only offers the button.
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('blocked'); } }));
  missing = Infinity;
  await page.goto(origin + '/terms');
  await card().waitFor();
  const blocked = requests;
  await page.clock.fastForward(600_000);
  await page.waitForTimeout(300);
  assert(requests === blocked, 'start-file-failure-no-storage-no-reload');
  // Caught errors are logged by React with console.error, not thrown to the page.
  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return checks;
}

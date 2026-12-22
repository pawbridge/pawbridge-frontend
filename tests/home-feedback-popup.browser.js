// 모의 API로 메인 의견 창(Figma 108 v1.1 B안)을 본다. 메일 링크와 주소 복사, "닫기"는 이번 방문(탭) 동안,
// "오늘 하루 보지 않기"는 다음 날 0시까지 안 뜨는지, 메인에만 뜨는지, 390px에서 AI 버튼을 가리지 않는지 확인한다.
async (page, origin) => {
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  const email = 'shyu6370@pawbridge.kr';
  const context = page.context();
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const mock = async target => target.route('**/*', async route => {
    const parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(route.request().url());
    if (!parts) return route.abort('blockedbyclient');
    const hostname = parts[1], path = parts[2] || '/';
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') return route.fallback();
    if (!path.startsWith('/api/v1/')) return route.continue();
    if (path === '/api/v1/animals') return route.fulfill({ status: 200, json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 } });
    return route.fulfill({ status: 503, json: { message: '모의 응답 없음' } });
  });
  const open = async (width, height) => {
    const tab = await context.newPage();
    tab.on('pageerror', error => pageErrors.push(error.message));
    await mock(tab);
    await tab.setViewportSize({ width, height });
    await tab.goto(origin + '/');
    await tab.getByRole('button', { name: 'AI에게 물어보기' }).waitFor();
    return tab;
  };
  const popupOf = tab => tab.getByRole('dialog', { name: '포우 브릿지, 써 보니 어떠셨나요?' });

  let tab = await open(1920, 1080);
  let popup = popupOf(tab);
  assert(await popup.isVisible(), 'shown-on-home');
  assert(await popup.getByRole('link', { name: email }).getAttribute('href') === `mailto:${email}`, 'mailto-link');
  await tab.screenshot({ path: '/tmp/pawbridge-feedback-popup-1920.png' });
  await popup.getByRole('button', { name: '주소 복사' }).click();
  await popup.getByText('주소를 복사했어요.').waitFor();
  assert(await tab.evaluate(() => navigator.clipboard.readText()) === email, 'copied-email');

  await popup.getByRole('button', { name: '닫기', exact: true }).click();
  assert(!(await popup.isVisible()), 'close-hides');
  await tab.reload(); await tab.getByRole('button', { name: 'AI에게 물어보기' }).waitFor();
  assert(!(await popupOf(tab).isVisible()), 'close-keeps-hidden-in-same-tab');
  await tab.close();

  tab = await open(1920, 1080);
  popup = popupOf(tab);
  assert(await popup.isVisible(), 'new-tab-shows-again');
  await popup.getByRole('button', { name: '오늘 하루 보지 않기' }).click();
  assert(!(await popup.isVisible()), 'today-hides');
  await tab.close();
  tab = await open(1920, 1080);
  assert(!(await popupOf(tab).isVisible()), 'today-keeps-hidden-in-new-tab');
  await tab.evaluate(() => localStorage.setItem('pawbridge-feedback-popup-hide-until', String(Date.now() - 1)));
  await tab.close();
  tab = await open(1920, 1080);
  assert(await popupOf(tab).isVisible(), 'shows-after-hide-until-passes');
  await tab.goto(origin + '/animals');
  await tab.getByRole('heading', { level: 1 }).first().waitFor();
  assert(!(await popupOf(tab).isVisible()), 'not-on-other-pages');
  await tab.close();

  tab = await open(390, 844);
  popup = popupOf(tab);
  assert(await popup.isVisible(), 'mobile-shown');
  const box = await popup.boundingBox(), ai = await tab.getByRole('button', { name: 'AI에게 물어보기' }).boundingBox();
  assert(box.y + box.height <= ai.y, `mobile-above-ai-button: ${JSON.stringify({ box, ai })}`);
  assert(box.x >= 0 && box.x + box.width <= 390, 'mobile-inside-screen');
  assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mobile-no-horizontal-overflow');
  await tab.screenshot({ path: '/tmp/pawbridge-feedback-popup-390.png' });
  await tab.emulateMedia({ colorScheme: 'dark' });
  await tab.evaluate(() => localStorage.setItem('pawbridge-theme', 'dark'));
  await tab.reload(); await popupOf(tab).waitFor();
  await tab.screenshot({ path: '/tmp/pawbridge-feedback-popup-390-dark.png' });
  await tab.close();

  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return { checks };
}

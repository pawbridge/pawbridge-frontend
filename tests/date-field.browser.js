// 모의 API로 공통 날짜 칸(Figma 109 B안)을 보호소 찾기의 "직접 선택"에서 본다.
// PC: 칸을 누르면 달력, 날짜를 누르면 들어가고 닫힘, 순서가 어긋나거나 오늘 이후인 날은 못 고름, 키보드, 직접 입력, 화면 안내.
// 휴대폰: 글자판 대신 달력만, 칸 폭에 맞음. 달력 코드는 열 때만 내려받고, 못 받으면 새로고침 없이 직접 쓰게 한다. 시각은 2026-12-22로 고정한다.
async (page, origin) => {
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  const same = (actual, expected, name) => assert(actual === expected, `${name}: ${JSON.stringify(actual)}`);
  const path = '/shelters?intakeFrom=2026-11-09&intakeTo=2026-12-08';
  const open = async options => {
    const context = await page.context().browser().newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...options });
    const tab = await context.newPage(); const scripts = [];
    tab.setDefaultTimeout(5000);
    tab.on('pageerror', error => pageErrors.push(error.message));
    tab.on('request', request => { if (request.resourceType() === 'script') scripts.push(request.url()); });
    await tab.clock.setFixedTime(new Date('2026-12-22T03:00:00Z'));
    await tab.route('**/*', async route => {
      const parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(route.request().url());
      if (!parts) return route.abort('blockedbyclient');
      if (parts[1] !== '127.0.0.1' && parts[1] !== 'localhost') return route.abort('blockedbyclient');
      if (!(parts[2] || '/').startsWith('/api/v1/')) return route.continue();
      if (parts[2] === '/api/v1/shelters/discovery') return route.fulfill({ json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 } });
      return route.fulfill({ status: 503, json: {} });
    });
    await tab.goto(origin + path);
    const start = tab.getByLabel('접수 시작일', { exact: true }), end = tab.getByLabel('접수 종료일', { exact: true });
    await start.waitFor();
    const calendar = name => tab.getByRole('dialog', { name: `${name} 달력` });
    const day = (name, text) => calendar(name).getByRole('button', { name: new RegExp(`${text} `) });
    return { context, tab, start, end, calendar, day, scripts };
  };

  const pc = await open({ viewport: { width: 1440, height: 1000 } });
  same(await pc.start.inputValue(), '2026. 11. 09.', 'start-text');
  same(await pc.end.inputValue(), '2026. 12. 08.', 'end-text');
  same(await pc.calendar('접수 시작일').count(), 0, 'closed-at-first');
  const before = pc.scripts.length;
  await pc.start.click(); await pc.day('접수 시작일', '11월 9일').waitFor();
  assert(pc.scripts.length > before, 'calendar-code-loads-on-open');
  assert(await pc.calendar('접수 시작일').getByText('2026년 11월', { exact: true }).isVisible(), 'opens-on-selected-month');
  assert(await pc.calendar('접수 시작일').getByText('칸에 직접 써도 돼요', { exact: false }).isVisible(), 'pc-typing-hint');
  await pc.tab.screenshot({ path: '/tmp/pawbridge-date-field-pc.png' });
  await pc.day('접수 시작일', '11월 16일').click();
  same(await pc.start.inputValue(), '2026. 11. 16.', 'picked-day-in-field');
  same(await pc.calendar('접수 시작일').count(), 0, 'closes-after-pick');
  assert(await pc.start.evaluate(node => node === document.activeElement), 'focus-back-to-field');

  await pc.tab.getByRole('button', { name: '접수 종료일 달력 열기', exact: true }).click(); await pc.day('접수 종료일', '12월 8일').waitFor();
  assert(await pc.day('접수 종료일', '12월 22일').isEnabled(), 'today-selectable');
  assert(await pc.day('접수 종료일', '12월 23일').isDisabled(), 'future-disabled');
  await pc.calendar('접수 종료일').getByRole('button', { name: '이전 달로 이동' }).click();
  assert(await pc.day('접수 종료일', '11월 16일').isEnabled(), 'same-day-range-selectable');
  assert(await pc.day('접수 종료일', '11월 15일').isDisabled(), 'before-start-disabled');
  await pc.tab.keyboard.press('Escape');
  same(await pc.calendar('접수 종료일').count(), 0, 'escape-closes');
  assert(await pc.end.evaluate(node => node === document.activeElement), 'escape-focus-back');
  await pc.start.click(); await pc.day('접수 시작일', '11월 16일').waitFor();
  await pc.tab.getByRole('heading', { level: 1 }).click();
  same(await pc.calendar('접수 시작일').count(), 0, 'outside-click-closes');

  await pc.end.focus(); same(await pc.calendar('접수 종료일').count(), 0, 'focus-alone-keeps-closed');
  await pc.tab.keyboard.press('ArrowDown'); await pc.day('접수 종료일', '12월 8일').waitFor();
  await pc.tab.keyboard.press('ArrowRight'); await pc.tab.keyboard.press('Enter');
  same(await pc.end.inputValue(), '2026. 12. 09.', 'keyboard-pick');

  const search = pc.tab.getByRole('button', { name: '검색', exact: true });
  await pc.end.fill('20261201'); await pc.end.blur();
  same(await pc.end.inputValue(), '2026. 12. 01.', 'typed-date-tidied');
  await search.click(); await pc.tab.waitForURL(/intakeFrom=2026-11-16&intakeTo=2026-12-01/);
  await pc.tab.getByText('접수일 2026-11-16 – 2026-12-01', { exact: false }).waitFor(); checks.push('typed-date-searched'); // 검색하면 조건 칸이 새로 그려진다
  await pc.end.fill('2026-12-31'); await search.click();
  assert((await pc.tab.getByRole('alert').innerText()).includes('오늘까지'), 'typed-future-explained');
  await pc.end.fill('2026. 1'); await search.click();
  assert((await pc.tab.getByRole('alert').innerText()).includes('시작일과 종료일을 확인'), 'incomplete-explained');
  same(await pc.end.inputValue(), '2026. 1', 'incomplete-text-kept');
  assert(pc.tab.url().includes('intakeTo=2026-12-01'), 'wrong-date-not-searched');
  await pc.context.close();

  const broken = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await broken.tab.route(/\/assets\/DateCalendar[^/]*\.js/, route => route.abort());
  await broken.tab.getByLabel('지역', { exact: true }).fill('쓰던 내용');
  await broken.start.tap();
  await broken.calendar('접수 시작일').getByText('달력을 불러오지 못했어요.', { exact: false }).waitFor();
  same(await broken.tab.getByLabel('지역', { exact: true }).inputValue(), '쓰던 내용', 'missing-calendar-keeps-form');
  same(await broken.start.getAttribute('inputmode'), 'numeric', 'missing-calendar-allows-typing-on-phone');
  await broken.context.close();

  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.start.tap(); await phone.day('접수 시작일', '11월 9일').waitFor();
  same(await phone.start.getAttribute('inputmode'), 'none', 'phone-no-keyboard');
  same(await phone.calendar('접수 시작일').getByText('칸에 직접 써도 돼요', { exact: false }).count(), 0, 'phone-no-typing-hint');
  const box = await phone.calendar('접수 시작일').boundingBox(), field = await phone.start.boundingBox();
  assert(Math.abs(box.x - field.x) <= 1 && Math.abs(box.width - field.width) <= 1, `phone-fits-field: ${JSON.stringify({ box, field })}`);
  assert(box.y >= 0 && box.y + box.height <= 844, `phone-calendar-on-screen: ${JSON.stringify(box)}`);
  assert(await phone.tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone-no-overflow');
  await phone.tab.screenshot({ path: '/tmp/pawbridge-date-field-phone.png' });
  await phone.day('접수 시작일', '11월 20일').tap();
  same(await phone.start.inputValue(), '2026. 11. 20.', 'phone-pick');
  await phone.context.close();

  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return { checks };
}

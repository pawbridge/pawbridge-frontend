// 모의 API로 시작일·종료일을 고르는 화면 네 곳(제보 검색, 유기동물 현황, 보호소 상세, 관리자 통계)이 공통 날짜 칸을 화면에 맞게 쓰는지 본다.
// 여는 법, 키보드, 직접 입력 같은 날짜 칸 자체의 동작은 date-field에서 본다. 여기서는 화면마다 다른 배치, 오늘 이후 막기, 조회 요청을 본다.
// 네 화면은 서로 기대지 않아 함께 돌리고, 실패는 끝까지 돌린 뒤 한꺼번에 알린다. 시각은 2026-12-22로 고정한다.
async (page, origin) => {
  const checks = [], failures = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  const same = (actual, expected, name) => assert(actual === expected, `${name}: ${JSON.stringify(actual)}`);
  const shelter = { id: 286, careRegNo: '327346201900001', name: '펫동물병원', organizationName: '대구광역시 수성구', address: '대구광역시 수성구 달구벌대로 3144', phone: '053-474-9820' };
  const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 };
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const admin = { user: { id: 99, name: '관리자', email: 'admin@example.invalid', role: 'ROLE_ADMIN' }, accessToken: 'local-mock-only', refreshToken: null };

  const open = async (path, options, auth) => {
    const context = await page.context().browser().newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...options });
    if (auth) await context.addInitScript(state => localStorage.setItem('auth-storage', JSON.stringify({ state, version: 0 })), auth);
    const tab = await context.newPage(); const requests = [];
    tab.setDefaultTimeout(5000);
    tab.on('pageerror', error => pageErrors.push(error.message));
    await tab.clock.setFixedTime(new Date('2026-12-22T03:00:00Z'));
    await tab.route('**/*', async route => {
      const url = route.request().url(), parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(url);
      if (!parts || (parts[1] !== '127.0.0.1' && parts[1] !== 'localhost')) return route.abort('blockedbyclient');
      const api = parts[2] || '/';
      if (!api.startsWith('/api/v1/')) return route.continue();
      requests.push(decodeURIComponent(url.slice(url.indexOf('/api/v1/'))));
      if (api === '/api/v1/reports') return route.fulfill({ json: { data: emptyPage } });
      if (api === '/api/v1/animals') return route.fulfill({ json: emptyPage });
      if (api === '/api/v1/shelters/by-care-reg-no/327346201900001') return route.fulfill({ json: shelter });
      if (api === '/api/v1/animals/stats/status' || api === '/api/v1/animals/stats/regional') return route.fulfill({ json: [] });
      if (api.endsWith('/intake-trend')) return route.fulfill({ json: { startDate: '2026-12-01', endDate: '2026-12-22', daily: [], previousDayCount: 0 } });
      return route.fulfill({ status: 503, json: {} });
    });
    await tab.goto(origin + path);
    const field = name => tab.getByLabel(name, { exact: true });
    const calendar = name => tab.getByRole('dialog', { name: `${name} 달력`, exact: true });
    const day = (name, text) => calendar(name).getByRole('button', { name: new RegExp(`${text} `) });
    const sent = async (part, name) => {
      for (let tries = 0; tries < 50 && !requests.some(request => request.includes(part)); tries++) await tab.waitForTimeout(50);
      assert(requests.some(request => request.includes(part)), `${name}: ${JSON.stringify(requests.slice(-4))}`);
    };
    const onScreen = async (name, label) => {
      const box = await calendar(name).boundingBox(), width = tab.viewportSize().width;
      assert(box.x >= 0 && box.x + box.width <= width, `${label}: ${JSON.stringify(box)}`);
      assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}-no-overflow`);
    };
    return { context, tab, requests, field, calendar, day, sent, onScreen };
  };

  const reports = async () => {
    const path = '/reports/missing?period=custom&from=2026-11-09&to=2026-12-08';
    const m = await open(path, phone); await m.field('시작일').waitFor();
    same(await m.field('시작일').inputValue(), '2026. 11. 09.', 'report-start-text');
    const from = await m.field('시작일').boundingBox(), to = await m.field('종료일').boundingBox();
    assert(to.y >= from.y + from.height && Math.abs(to.x - from.x) <= 1 && Math.abs(to.width - from.width) <= 1, `report-phone-stacked: ${JSON.stringify({ from, to })}`);
    same(from.height, 48, 'report-field-height');
    await m.field('시작일').tap(); await m.day('시작일', '11월 9일').waitFor();
    await m.onScreen('시작일', 'report-phone-calendar');
    await m.day('시작일', '11월 16일').tap();
    await m.field('종료일').tap(); await m.day('종료일', '12월 22일').waitFor();
    assert(await m.day('종료일', '12월 23일').isDisabled(), 'report-future-disabled');
    await m.day('종료일', '12월 21일').tap();
    await m.tab.getByRole('button', { name: '검색', exact: true }).tap();
    await m.sent('from=2026-11-16&to=2026-12-21', 'report-searched');
    await m.context.close();

    const pc = await open(path, { viewport: { width: 1440, height: 1000 } }); await pc.field('시작일').waitFor();
    const left = await pc.field('시작일').boundingBox(), right = await pc.field('종료일').boundingBox();
    assert(left.y === right.y && right.x >= left.x + left.width, `report-pc-side-by-side: ${JSON.stringify({ left, right })}`);
    await pc.field('종료일').fill(''); await pc.tab.getByRole('button', { name: '검색', exact: true }).click();
    same(await pc.tab.getByRole('search').getByRole('alert').innerText(), '시작일과 종료일을 모두 선택해 주세요.', 'report-empty-explained');
    await pc.context.close();
  };

  const stats = async () => {
    const show = async options => {
      const view = await open('/animals/stats', options);
      await view.tab.getByRole('button', { name: '직접 선택', exact: true }).click();
      const dialog = view.tab.getByRole('dialog', { name: '조회 기간 선택', exact: true });
      await dialog.waitFor(); return { ...view, dialog };
    };
    const inside = async (view, name, label) => {
      const box = await view.calendar(name).boundingBox(), frame = await view.dialog.boundingBox(), field = await view.field(name).boundingBox();
      assert(box.y >= field.y + field.height && box.x >= frame.x && box.x + box.width <= frame.x + frame.width && box.y + box.height <= frame.y + frame.height, `${label}: ${JSON.stringify({ box, frame })}`);
    };
    const m = await show(phone);
    same(await m.field('시작일').inputValue(), '2026. 12. 22.', 'stats-start-text');
    same((await m.field('시작일').boundingBox()).height, 44, 'stats-field-height');
    const closed = await m.dialog.boundingBox();
    await m.field('시작일').tap(); await m.day('시작일', '12월 22일').waitFor();
    assert((await m.dialog.boundingBox()).height > closed.height + 250, 'stats-dialog-grows');
    await inside(m, '시작일', 'stats-phone-calendar-inside');
    // 달력을 편 채 아래 칸이나 버튼을 눌러도, 달력이 먼저 접히며 자리가 밀려 헛눌리지 않는다.
    await m.field('종료일').tap(); await m.day('종료일', '12월 22일').waitFor();
    same(await m.calendar('시작일').count(), 0, 'stats-one-calendar-at-a-time');
    assert(await m.day('종료일', '12월 23일').isDisabled(), 'stats-future-disabled');
    await m.field('시작일').tap(); await m.day('시작일', '12월 1일').tap();
    await m.field('종료일').tap(); await m.day('종료일', '12월 22일').waitFor();
    await m.tab.getByRole('button', { name: '기간 적용', exact: true }).tap();
    await m.dialog.waitFor({ state: 'hidden' });
    await m.sent('/animals/stats/status?startDate=2026-12-01&endDate=2026-12-22', 'stats-applied-with-calendar-open');
    await m.context.close();

    const low = await show({ ...phone, viewport: { width: 390, height: 600 } });
    await low.field('종료일').tap(); await low.day('종료일', '12월 22일').waitFor();
    const lowDay = await low.day('종료일', '12월 31일').boundingBox();
    assert(lowDay.y >= 0 && lowDay.y + lowDay.height <= 600, `stats-low-screen-scrolls-to-calendar: ${JSON.stringify(lowDay)}`);
    await low.context.close();

    const pc = await show({ viewport: { width: 1440, height: 900 } });
    await pc.field('종료일').click(); await pc.day('종료일', '12월 22일').waitFor();
    await inside(pc, '종료일', 'stats-pc-calendar-inside');
    // Figma 110 v1.1: PC 대화창은 448px이고, 달력은 나란한 두 칸 아래를 꽉 채운다.
    same((await pc.dialog.boundingBox()).width, 448, 'stats-pc-dialog-width');
    const spans = async name => {
      const from = await pc.field('시작일').boundingBox(), to = await pc.field('종료일').boundingBox(), box = await pc.calendar(name).boundingBox();
      assert(from.y === to.y && Math.abs(box.x - from.x) <= 1 && Math.abs(box.x + box.width - to.x - to.width) <= 1, `stats-pc-calendar-under-both: ${name} ${JSON.stringify({ from, to, box })}`);
    };
    await spans('종료일');
    await pc.field('시작일').click(); await pc.day('시작일', '12월 22일').waitFor();
    await spans('시작일');
    await pc.calendar('시작일').getByRole('button', { name: '이전 달로 이동' }).click();
    assert(await pc.calendar('시작일').getByText('2026년 11월', { exact: true }).isVisible(), 'stats-month-move-keeps-calendar');
    await pc.field('종료일').click(); await pc.day('종료일', '12월 22일').waitFor();
    await pc.tab.keyboard.press('Escape');
    same(await pc.calendar('종료일').count(), 0, 'stats-escape-closes-calendar');
    assert(await pc.dialog.isVisible(), 'stats-escape-keeps-dialog');
    await pc.field('시작일').click(); await pc.day('시작일', '12월 22일').waitFor();
    for (let tab = 0; tab < 12 && await pc.calendar('시작일').count(); tab++) await pc.tab.keyboard.press('Tab');
    same(await pc.calendar('시작일').count(), 0, 'stats-tab-out-closes-calendar');
    await pc.field('시작일').fill(''); await pc.tab.getByRole('button', { name: '기간 적용', exact: true }).click();
    const alert = pc.dialog.getByRole('alert'); await alert.waitFor();
    same(await pc.field('시작일').getAttribute('aria-invalid'), 'true', 'stats-error-marked');
    same(await pc.field('시작일').getAttribute('aria-describedby'), await alert.getAttribute('id'), 'stats-error-described');
    await pc.context.close();
  };

  const shelterAnimals = async () => {
    const pc = await open('/shelters/327346201900001?intakeFrom=2026-11-09&intakeTo=2026-12-08', { viewport: { width: 1440, height: 1000 } });
    await pc.field('접수 시작일').waitFor();
    same(await pc.field('접수 시작일').inputValue(), '2026. 11. 09.', 'shelter-start-text');
    same((await pc.field('접수 시작일').boundingBox()).height, 48, 'shelter-field-height');
    await pc.field('접수 종료일').click(); await pc.day('접수 종료일', '12월 8일').waitFor();
    assert(await pc.day('접수 종료일', '12월 23일').isDisabled(), 'shelter-future-disabled');
    await pc.onScreen('접수 종료일', 'shelter-pc-calendar');
    await pc.day('접수 종료일', '12월 10일').click();
    const apply = pc.tab.getByRole('button', { name: '기간 적용', exact: true });
    await pc.field('접수 종료일').fill('2026-12-31'); await apply.click();
    assert((await pc.tab.getByRole('alert').filter({ hasText: '오늘까지' }).count()) === 1, 'shelter-typed-future-explained');
    assert(!pc.requests.some(request => request.includes('2026-12-31')), 'shelter-future-not-requested');
    await pc.field('접수 종료일').fill('2026-12-10'); await apply.click();
    await pc.tab.waitForURL(/intakeFrom=2026-11-09&intakeTo=2026-12-10/); checks.push('shelter-applied');
    await pc.context.close();
    const m = await open('/shelters/327346201900001?intakeFrom=2026-11-09&intakeTo=2026-12-08', phone);
    await m.field('접수 시작일').tap(); await m.day('접수 시작일', '11월 9일').waitFor();
    await m.onScreen('접수 시작일', 'shelter-phone-calendar'); await m.context.close();
  };

  const adminStatistics = async () => {
    for (const [width, touch] of [[1440, false], [1024, false], [640, false], [390, true]]) {
      const view = await open('/admin/statistics', touch ? phone : { viewport: { width, height: 900 } }, admin);
      await view.field('종료일').waitFor();
      same(await view.field('종료일').inputValue(), '2026. 12. 22.', `admin-end-text-${width}`);
      await view.field('종료일').click(); await view.day('종료일', '12월 22일').waitFor();
      await view.onScreen('종료일', `admin-calendar-${width}`);
      if (width === 1440) {
        same((await view.field('종료일').boundingBox()).height, 48, 'admin-field-height');
        assert(await view.day('종료일', '12월 23일').isDisabled(), 'admin-future-disabled');
        await view.day('종료일', '12월 20일').click();
        await view.field('시작일').click(); await view.day('시작일', '12월 1일').waitFor();
        assert(await view.day('시작일', '12월 20일').isEnabled() && await view.day('시작일', '12월 21일').isDisabled(), 'start-after-end-disabled');
        await view.day('시작일', '12월 1일').click();
        await view.tab.getByRole('button', { name: '조회', exact: true }).click();
        await view.sent('startDate=2026-12-01&endDate=2026-12-20', 'admin-searched');
      }
      await view.context.close();
    }
  };

  await Promise.all(Object.entries({ reports, stats, shelterAnimals, adminStatistics }).map(([name, run]) =>
    run().catch(error => failures.push(`[${name}] ${error.message.split('\n')[0]}`))));
  assert(failures.length === 0, failures.join(' // '));
  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return { checks };
}

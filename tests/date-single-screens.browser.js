// 모의 API로 날짜를 하나씩 쓰는 화면 네 곳(사진으로 찾기, 제보 작성, 동물 등록, 동물 수정)이 공통 날짜 칸을 화면에 맞게 쓰는지 본다.
// 날짜 칸 자체의 동작은 date-field에서 본다. 여기서는 화면마다 다른 배치, 고를 수 있는 날, 쓰다 만 날짜를 알리고 멈추는 것을 본다.
// 네 화면은 서로 기대지 않아 함께 돌리고, 실패는 끝까지 돌린 뒤 한꺼번에 알린다. 시각은 2026-12-22로 고정한다.
async (page, origin) => {
  const checks = [], failures = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  const same = (actual, expected, name) => assert(actual === expected, `${name}: ${JSON.stringify(actual)}`);
  const pc = { viewport: { width: 1440, height: 1000 } }, phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const shelter = { id: 98, userId: 98, name: '모의보호소', nickname: '모의보호소', email: 'shelter@example.invalid', role: 'ROLE_SHELTER', careRegNo: '311000000001' };
  const animal = {
    id: 1, species: 'DOG', breed: '믹스견', gender: 'MALE', neuterStatus: 'YES', status: 'PROTECT', careRegNo: '311000000001', apiSource: 'MANUAL', imageUrl: '',
    happenDate: '2026-12-08', happenPlace: '서울시 마포구 망원동', noticeStartDate: '2026-12-10', noticeEndDate: '2026-12-24',
  };

  const open = async (path, options) => {
    const context = await page.context().browser().newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...options });
    await context.addInitScript(user => localStorage.setItem('auth-storage', JSON.stringify({ state: { user, accessToken: 'local-mock-only', refreshToken: null }, version: 0 })), shelter);
    const tab = await context.newPage(), writes = [], alerts = [];
    tab.setDefaultTimeout(5000);
    tab.on('pageerror', error => pageErrors.push(error.message));
    tab.on('dialog', dialog => { alerts.push(dialog.message()); return dialog.accept(); });
    await tab.clock.setFixedTime(new Date('2026-12-22T03:00:00Z'));
    await tab.route('**/*', async route => {
      const request = route.request(), parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(request.url());
      if (!parts || (parts[1] !== '127.0.0.1' && parts[1] !== 'localhost')) return route.abort('blockedbyclient');
      const api = parts[2] || '/';
      if (!api.startsWith('/api/v1/')) return route.continue();
      if (request.method() !== 'GET') writes.push({ api, body: request.postData() || '' });
      if (api === '/api/v1/animals/lost-candidates') return route.fulfill({ json: { candidates: [], deceasedCandidates: [] } });
      if (api === '/api/v1/animals' || api === '/api/v1/animals/1') return route.fulfill({ json: animal });
      if (api === '/api/v1/users/me') return route.fulfill({ json: { code: 200, data: shelter } });
      if (api === '/api/v1/notes/stream') return route.fulfill({ status: 429, body: '' });
      return route.fulfill({ status: 503, json: {} });
    });
    await tab.goto(origin + path);
    // 이름 뒤에 필수 표시(*)가 붙는 칸이 있다.
    const field = name => tab.getByRole('textbox', { name: new RegExp(`^${name}( \\*)?$`) });
    const calendar = name => tab.getByRole('dialog', { name: `${name} 달력`, exact: true });
    const day = (name, text) => calendar(name).getByRole('button', { name: new RegExp(`${text} `) });
    const sent = async (api, count, name) => {
      for (let tries = 0; tries < 60 && writes.filter(write => write.api === api).length < count; tries++) await tab.waitForTimeout(50);
      same(writes.filter(write => write.api === api).length, count, name);
      return writes.filter(write => write.api === api).at(-1).body;
    };
    // 달력의 마지막 날이 상자에 잘리거나 다른 것에 덮이지 않아 실제로 눌리는지 본다.
    const reachable = async (name, label) => {
      // 넘침을 숨기는 상자는 스크립트로는 스크롤되므로, 눌리는지만 보면 잘린 것을 놓친다. 달력을 담은 상자가 넘치지 않는지 먼저 본다.
      assert(await calendar(name).evaluate(node => { for (let box = node.parentElement; box && box.tagName !== 'MAIN'; box = box.parentElement) if (getComputedStyle(box).overflowY !== 'visible' && box.scrollHeight > box.clientHeight) return false; return true; }), `${label}-calendar-inside-box`);
      const last = day(name, '12월 31일'); await last.scrollIntoViewIfNeeded();
      assert(await last.evaluate(node => { const box = node.getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2); return !!hit && node.contains(hit); }), `${label}-calendar-not-cut`);
      assert(await tab.evaluate(() => [document.documentElement, document.querySelector('main')].every(node => node.scrollWidth <= node.clientWidth)), `${label}-no-overflow`);
    };
    return { context, tab, writes, alerts, field, calendar, day, sent, reachable };
  };

  const photoSearch = async () => {
    const view = await open('/animals/lost', pc), api = '/api/v1/animals/lost-candidates';
    const date = view.field('실종 날짜'), search = view.tab.getByRole('button', { name: '사진으로 후보 찾기', exact: true });
    await view.tab.getByLabel('실종동물 사진', { exact: true }).setInputFiles('tests/fixtures/lost-search.png');
    await view.tab.getByAltText('선택한 실종동물 사진').waitFor();
    await view.tab.getByLabel('실종 날짜', { exact: true }).click(); await view.day('실종 날짜', '12월 22일').waitFor();
    assert(await view.day('실종 날짜', '12월 23일').isDisabled(), 'photo-future-disabled');
    await view.reachable('실종 날짜', 'photo-pc');
    await view.day('실종 날짜', '12월 8일').click(); same(await date.inputValue(), '2026. 12. 08.', 'photo-picked');

    const alert = view.tab.locator('form').getByRole('alert');
    await date.fill('2026. 12.'); await search.click();
    same(await alert.innerText(), '실종 날짜를 확인해 주세요. 2026. 12. 08.처럼 써 주세요.', 'photo-half-typed-explained');
    same(await date.getAttribute('aria-describedby'), await alert.getAttribute('id'), 'photo-half-typed-described');
    await date.fill('2026-12-31'); await search.click();
    same(await alert.innerText(), '실종 날짜를 확인해 주세요. 오늘까지의 날짜만 쓸 수 있어요.', 'photo-typed-future-explained');
    same(view.writes.length, 0, 'photo-wrong-date-not-searched');
    await date.fill('2026-12-08'); same(await alert.count(), 0, 'photo-error-cleared'); await search.click();
    assert((await view.sent(api, 1, 'photo-searched')).includes('2026-12-08'), 'photo-date-sent');
    await date.fill(''); await search.click();
    assert(!(await view.sent(api, 2, 'photo-searched-without-date')).includes('lostDate'), 'photo-empty-date-not-sent');
    await view.context.close();
    const m = await open('/animals/lost', phone);
    await m.field('실종 날짜').tap(); await m.day('실종 날짜', '12월 22일').waitFor(); await m.reachable('실종 날짜', 'photo-phone'); await m.context.close();
  };

  const report = async () => {
    const view = await open('/reports/new?kind=MISSING', pc), date = view.field('날짜');
    await view.tab.getByLabel(/^날짜/).first().click(); await view.day('날짜', '12월 22일').waitFor();
    assert(await view.day('날짜', '12월 23일').isDisabled(), 'report-future-disabled');
    await view.reachable('날짜', 'report-pc');
    await view.day('날짜', '12월 8일').click(); same(await date.inputValue(), '2026. 12. 08.', 'report-picked');
    same((await date.boundingBox()).height, 48, 'report-field-height');
    await view.tab.getByRole('combobox', { name: '시·도 *', exact: true }).selectOption('서울특별시');
    await view.tab.getByRole('combobox', { name: '동물 종류 *', exact: true }).selectOption('DOG');
    await view.tab.getByLabel(/^지역 설명/).fill('서울 마포구 상암동'); await view.tab.getByLabel(/^상황 설명/).fill('모의 설명');
    await view.tab.getByRole('checkbox').check();
    const submit = view.tab.getByRole('button', { name: '제보 등록', exact: true });
    for (const [text, name] of [['2026. 12.', 'half-typed'], ['2026-12-31', 'typed-future']]) {
      await date.fill(text); await submit.click();
      assert((await view.tab.getByRole('main').getByRole('alert').innerText()).startsWith('날짜, 지역'), `report-${name}-explained`);
    }
    await date.fill(''); await submit.click();
    assert(await date.evaluate(node => node.validity.valueMissing), 'report-date-required');
    same(view.writes.length, 0, 'report-wrong-date-not-sent');
    await view.context.close();
    const m = await open('/reports/new?kind=MISSING', phone);
    await m.field('날짜').tap(); await m.day('날짜', '12월 22일').waitFor(); await m.reachable('날짜', 'report-phone'); await m.context.close();
  };

  // 등록과 수정은 같은 칸을 쓴다. 넓은 화면은 날짜 두 칸이 나란하고 사진이 옆에, 1023px까지는 휴대폰처럼 위아래로 놓인다(Figma 111 v1.1).
  const layout = async (path, name) => {
    for (const width of [768, 1023, 1024]) {
      const view = await open(path, { viewport: { width, height: 1024 } });
      const start = view.field('공고 시작일'), end = view.field('공고 종료일'); await start.waitFor();
      if (name === 'create') { await start.fill('2026-12-10'); await end.fill('2026-12-24'); }
      const from = await start.boundingBox(), to = await end.boundingBox(), breed = await view.tab.getByPlaceholder('예: 믹스견', { exact: false }).boundingBox();
      const photo = await view.tab.getByText('대표 이미지', { exact: false }).first().boundingBox();
      if (width < 1024) {
        assert(to.y >= from.y + from.height && to.x === from.x && to.width === from.width && from.width === breed.width, `${name}-${width}-dates-stacked: ${JSON.stringify({ from, to, breed })}`);
        assert(photo.y > breed.y + breed.height && photo.x === breed.x, `${name}-${width}-photo-below: ${JSON.stringify({ photo, breed })}`);
      } else {
        assert(to.y === from.y && to.x >= from.x + from.width, `${name}-${width}-dates-side-by-side: ${JSON.stringify({ from, to })}`);
        assert(photo.x >= breed.x + breed.width, `${name}-${width}-photo-beside: ${JSON.stringify({ photo, breed })}`);
      }
      assert(await end.evaluate(node => node.scrollWidth <= node.clientWidth), `${name}-${width}-date-not-cut`);
      await end.click(); await view.day('공고 종료일', '12월 24일').waitFor(); await view.reachable('공고 종료일', `${name}-${width}`);
      await view.context.close();
    }
  };

  const create = async () => {
    const view = await open('/animals/new', pc), api = '/api/v1/animals', submit = view.tab.getByRole('button', { name: '등록하기', exact: true });
    await view.tab.getByLabel('발견 일자', { exact: true }).click(); await view.day('발견 일자', '12월 22일').waitFor();
    assert(await view.day('발견 일자', '12월 23일').isDisabled(), 'create-found-future-disabled');
    await view.reachable('발견 일자', 'create-found');
    await view.day('발견 일자', '12월 8일').click(); same(await view.field('발견 일자').inputValue(), '2026. 12. 08.', 'create-found-picked');
    await view.field('공고 시작일').click(); await view.day('공고 시작일', '12월 10일').click();
    // 공고는 오늘 이후에 끝나므로 앞날도 고를 수 있다.
    await view.field('공고 종료일').click(); await view.day('공고 종료일', '12월 24일').click();
    for (const [label, option] of [['성별', '수컷'], ['중성화 여부', '중성화 완료']]) {
      await view.tab.getByRole('button', { name: new RegExp(`^${label} \\*`) }).click(); await view.tab.getByText(option, { exact: true }).last().click();
    }
    await view.field('발견 일자').fill('2026. 12.'); await submit.click();
    same(view.alerts.at(-1), '발견 일자를 확인해 주세요. 2026. 12. 08.처럼 써 주세요.', 'create-half-typed-explained');
    await view.field('발견 일자').fill('2026-12-31'); await submit.click();
    same(view.alerts.at(-1), '발견 일자를 확인해 주세요. 오늘까지의 날짜만 쓸 수 있어요.', 'create-typed-future-explained');
    await view.field('발견 일자').fill('2026-12-08'); await view.field('공고 종료일').fill('2026. 12.'); await submit.click();
    same(view.alerts.at(-1), '공고 종료일을 확인해 주세요. 2026. 12. 08.처럼 써 주세요.', 'create-notice-half-typed-explained');
    await view.field('공고 종료일').fill(''); await submit.click();
    same(view.alerts.at(-1), '공고 종료일을 입력해주세요.', 'create-notice-required');
    same(view.writes.length, 0, 'create-wrong-date-not-sent');
    await view.field('공고 종료일').fill('2026-12-24'); await submit.click();
    const body = JSON.parse(await view.sent(api, 1, 'create-sent'));
    same([body.happenDate, body.noticeStartDate, body.noticeEndDate].join(), '2026-12-08,2026-12-10,2026-12-24', 'create-dates-sent');
    await view.tab.waitForURL(/\/animals\/1$/);
    await view.context.close();
    // 휴대폰에서 두 칸이 나란해도 고르기 전 안내가 꺾이지 않아 두 칸의 높이가 한 줄로 같다.
    const m = await open('/animals/new', phone);
    const heights = []; for (const label of ['성별', '중성화 여부']) heights.push((await m.tab.getByRole('button', { name: new RegExp(`^${label} \\*`) }).boundingBox()).height);
    assert(heights.every(height => height <= 52), `create-phone-selects-one-line: ${heights}`); await m.context.close();
    await layout('/animals/new', 'create');
  };

  const edit = async () => {
    const view = await open('/animals/1/edit', pc), api = '/api/v1/animals/1', submit = view.tab.getByRole('button', { name: '수정하기', exact: true });
    const found = view.tab.getByLabel('발견 일자', { exact: true }); await found.waitFor();
    same(await found.inputValue(), '2026. 12. 08.', 'edit-saved-date-shown');
    await found.fill('12. 08.'); await submit.click();
    same(view.alerts.at(-1), '발견 일자를 확인해 주세요. 2026. 12. 08.처럼 써 주세요.', 'edit-half-typed-explained');
    await found.fill('2026-12-31'); await submit.click();
    same(view.alerts.at(-1), '발견 일자를 확인해 주세요. 오늘까지의 날짜만 쓸 수 있어요.', 'edit-typed-future-explained');
    await found.fill('2026-12-08'); await view.field('공고 시작일').fill('2026'); await submit.click();
    same(view.alerts.at(-1), '공고 시작일을 확인해 주세요. 2026. 12. 08.처럼 써 주세요.', 'edit-notice-half-typed-explained');
    same(view.writes.length, 0, 'edit-wrong-date-not-sent');
    await view.field('공고 시작일').click(); await view.day('공고 시작일', '12월 25일').click();
    // 칸을 모두 비웠을 때만 저장된 날짜를 지운다.
    await found.fill(''); await submit.click();
    const body = JSON.parse(await view.sent(api, 1, 'edit-sent'));
    same([String(body.happenDate), body.noticeStartDate, body.noticeEndDate].join(), 'null,2026-12-25,2026-12-24', 'edit-dates-sent');
    await view.tab.waitForURL(/\/animals\/1$/);
    await view.context.close();
    const m = await open('/animals/1/edit', phone);
    await m.field('공고 종료일').tap(); await m.day('공고 종료일', '12월 24일').waitFor(); await m.reachable('공고 종료일', 'edit-phone'); await m.context.close();
    await layout('/animals/1/edit', 'edit');
  };

  await Promise.all(Object.entries({ photoSearch, report, create, edit }).map(([name, run]) =>
    run().catch(error => failures.push(`[${name}] ${error.message.split('\n')[0]}`))));
  assert(failures.length === 0, failures.join(' // '));
  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return { checks };
}

// 모의 API로 동물 상세의 "특징" 아래 건강 표현 버튼과 풀이 창을 데스크톱(오른쪽 패널)과 모바일(아래에서 올라오는 창)에서 본다.
// 버튼 글자는 공고에 적힌 그대로 나오고, 풀이를 받지 못하면 버튼 없이 나머지 화면이 그대로여야 한다.
async (page, origin) => {
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  page.on('pageerror', error => pageErrors.push(error.message));
  const animal = {
    id: 35798, species: 'DOG', breed: '믹스견', gender: 'MALE', age: 0, weight: '2.1(Kg)', color: '갈색&검정', neuterStatus: 'NO',
    specialMark: '착하고 순함, 심장사상충 양성, 접종(종합백신/광견병)', status: 'PROTECT', shelterId: 294, shelterName: '한마음동물병원',
    apmsNoticeNo: '인천-서구-2026-00297', happenPlace: '오류동', happenDate: '2026-06-05', shelter: { phone: '032-000-0000' },
  };
  const source = (org, title, path) => ({ org, title, url: `https://example.org/${path}`, checkedAt: '2026-11-06', language: 'ko' });
  const heartworm = {
    id: 'heartworm-positive', title: '심장사상충 양성', basis: 'notice',
    summary: [
      '심장사상충은 모기가 옮기는 기생충입니다. 몸 안에서 몇 달에 걸쳐 성충으로 자라 심장과 폐로 가는 혈관에 삽니다.',
      '성충이 몸 안에 오래 있을수록 심장과 폐에 손상이 커지므로 치료 계획을 미리 확인하는 것이 중요합니다.',
      '치료를 시작하기 전에 다른 검사로 한 번 더 확인합니다.',
      '치료는 수의사가 여러 단계로 나눠 진행하며 몇 달에 걸칩니다.',
    ],
    cautions: ['치료하는 동안과 회복 기간에는 운동을 제한해야 합니다.', '치료가 끝난 뒤에도 연중 예방과 매년 검사가 이어집니다.'],
    askShelter: ['치료를 시작했는지, 시작했다면 어느 단계인지', '운동 제한 기간과 주의사항을 안내받았는지', '예방약을 먹이고 있는지, 다음 검사는 언제인지'],
    sources: [source('미국심장사상충학회', '2024 지침', 'ahs'), source('Merck Veterinary Manual', '심장사상충', 'merck')],
  };
  const vaccine = {
    id: 'vaccination-notation-dog', title: '개 접종 표기', basis: 'notice',
    summary: ['종합백신은 홍역, 아데노바이러스, 파보를 막는 백신입니다.'],
    cautions: ['접종 항목과 날짜를 접종 기록으로 확인하세요.'],
    askShelter: ['종합백신을 몇 차까지 맞았는지'],
    sources: [source('WSAVA', '2024 접종 지침', 'wsava-2024'), source('WSAVA', '2016 접종 지침', 'wsava-2016')],
  };
  const rabies = {
    id: 'rabies-vaccination', title: '광견병 접종 표기', basis: 'notice',
    summary: ['광견병 예방주사는 매년 한 번 맞히도록 권고됩니다.'],
    cautions: ['마지막 접종일에 따라 다음 접종 시기가 달라집니다.'],
    askShelter: ['광견병 접종을 언제 했는지'],
    sources: [source('WSAVA', '2024 접종 지침', 'wsava-2024')],
  };
  const expressions = [{ text: '심장사상충 양성', notes: [heartworm] }, { text: '접종(종합백신/광견병)', notes: [vaccine, rabies] }];
  let current = animal, notes = { status: 200, json: expressions }, noteRequests = 0;
  await page.route('**/*', async route => {
    const parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(route.request().url());
    if (!parts) return route.abort('blockedbyclient');
    const hostname = parts[1], path = parts[2] || '/';
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') return route.fallback();
    if (!path.startsWith('/api/v1/')) return route.continue();
    if (path === '/api/v1/animals/35798') return route.fulfill({ status: 200, json: current });
    if (path === '/api/v1/animals/35798/health-notes') { noteRequests += 1; return route.fulfill(notes); }
    if (path === '/api/v1/animals/35798/similar') return route.fulfill({ status: 200, json: [] });
    return route.fulfill({ status: 503, json: { message: '모의 응답 없음' } });
  });

  const chip = text => page.getByRole('button', { name: text, exact: true });
  const panel = page.getByRole('dialog');
  const askAi = page.getByRole('button', { name: 'AI에게 물어보기' });
  const closed = () => panel.waitFor({ state: 'detached' });

  for (const viewport of [{ name: 'desktop', width: 1920, height: 1080 }, { name: 'mobile', width: 390, height: 844 }]) {
    const mobile = viewport.name === 'mobile';
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(origin + '/animals/35798');
    await chip('심장사상충 양성').waitFor();
    assert(await chip('접종(종합백신/광견병)').isVisible(), `${viewport.name}-chip-text-as-written`);
    await page.screenshot({ path: `/tmp/pawbridge-health-notes-${viewport.name}-chips.png` });

    await chip('심장사상충 양성').click();
    await panel.getByRole('heading', { name: '심장사상충 양성', level: 2 }).waitFor();
    assert(!(await askAi.isVisible()), `${viewport.name}-ai-button-hidden-while-open`);
    assert(await chip('심장사상충 양성').getAttribute('aria-expanded') === 'true', `${viewport.name}-chip-marked-open`);
    await page.waitForTimeout(50);
    const box = await panel.boundingBox();
    if (mobile) {
      assert(box.x === 0 && box.width === 390 && Math.round(box.y + box.height) === 844 && box.y >= 100, `mobile-sheet-from-bottom: ${JSON.stringify(box)}`);
    } else {
      assert(box.width === 440 && box.x + box.width === 1920 && box.y === 64 && box.height === 1016, `desktop-panel-right: ${JSON.stringify(box)}`);
    }

    // 요약은 앞의 두 문장만 먼저 보이고, 나머지는 눌러서 본다.
    assert(await panel.getByText(heartworm.summary[1]).isVisible() && await panel.getByText(heartworm.summary[2]).count() === 0, `${viewport.name}-first-two-sentences`);
    await page.screenshot({ path: `/tmp/pawbridge-health-notes-${viewport.name}-panel.png` });
    await panel.getByRole('button', { name: '설명 2개 더 읽기' }).click();
    assert(await panel.getByText(heartworm.summary[3]).isVisible(), `${viewport.name}-rest-of-sentences`);
    assert(await panel.getByRole('link', { name: '보호소에 전화로 물어보기' }).getAttribute('href') === 'tel:0320000000', `${viewport.name}-phone-link`);
    const links = await panel.getByRole('link', { name: /미국심장사상충학회|Merck/ }).evaluateAll(nodes => nodes.map(node => [node.getAttribute('href'), node.rel]));
    assert(links.length === 2 && links[0][0] === 'https://example.org/ahs' && links.every(([, rel]) => rel.includes('noopener')), `${viewport.name}-source-links: ${JSON.stringify(links)}`);

    await page.keyboard.press('Escape');
    await closed();
    assert(await chip('심장사상충 양성').evaluate(node => node === document.activeElement), `${viewport.name}-focus-back-to-chip`);
    assert(await askAi.isVisible(), `${viewport.name}-ai-button-back`);

    // 한 표현에 풀이가 여럿이면 한 창에 공고 순서대로 나오고, 같은 출처는 한 번만 적는다.
    await chip('접종(종합백신/광견병)').click();
    await panel.getByRole('heading', { name: rabies.title }).waitFor();
    const titles = await panel.getByRole('heading', { level: 3 }).allTextContents();
    assert(titles.indexOf(vaccine.title) < titles.indexOf(rabies.title), `${viewport.name}-notes-in-order: ${titles}`);
    assert(await panel.getByRole('link', { name: /WSAVA/ }).count() === 2, `${viewport.name}-same-source-once`);
    if (!mobile) {
      // 창을 닫지 않고 다른 표현을 누르면 내용이 바뀌고 요약은 다시 두 문장부터 보인다.
      await chip('심장사상충 양성').evaluate(node => node.click());
      await panel.getByRole('button', { name: '설명 2개 더 읽기' }).waitFor();
      assert(await panel.count() === 1, 'desktop-one-panel');
    }
    await panel.getByRole('button', { name: '풀이 닫기' }).click();
    await closed();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${viewport.name}-no-horizontal-scroll`);

    if (mobile) {
      // 손잡이를 조금 끌면 그대로 있고, 충분히 끌어내리면 닫힌다.
      await chip('심장사상충 양성').click();
      const handle = await panel.locator('[data-sheet-handle]').boundingBox();
      const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2;
      const drag = async distance => {
        await page.mouse.move(x, y); await page.mouse.down();
        await page.mouse.move(x, y + distance, { steps: 4 }); await page.mouse.up();
      };
      await drag(30);
      assert(await panel.isVisible() && (await panel.boundingBox()).y === box.y, 'mobile-short-drag-stays');
      await drag(200);
      await closed();
      assert(await page.evaluate(() => getComputedStyle(document.body).overflow) !== 'hidden', 'mobile-page-scrolls-again');
    } else {
      // 대화 중에 풀이를 열었다 닫아도 대화 창과 쓰던 글이 남아 있다.
      await askAi.click();
      await page.getByLabel('질문', { exact: true }).fill('산책해도 되나요');
      await chip('심장사상충 양성').evaluate(node => node.click());
      await panel.getByRole('button', { name: '풀이 닫기' }).click();
      await closed();
      assert(await page.getByLabel('질문', { exact: true }).inputValue() === '산책해도 되나요', 'desktop-chat-kept');
    }
  }

  // 긴 표현도 화면 밖으로 넘치지 않는다. 전화번호가 없으면 전화 버튼이 없다.
  current = { ...animal, shelter: undefined };
  notes = { status: 200, json: [{ text: '우측후지골절로파행및전신피부염심함'.repeat(3), notes: [heartworm] }] };
  await page.goto(origin + '/animals/35798');
  await chip(notes.json[0].text).click();
  await panel.waitFor();
  assert(await panel.getByRole('link', { name: '보호소에 전화로 물어보기' }).count() === 0, 'no-phone-no-call-button');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'long-text-no-horizontal-scroll');

  // 풀이를 받지 못하거나 풀이가 없으면 안내 문구와 버튼 없이 공고 글만 보인다. 로그인 화면으로 보내지도 않는다.
  current = animal;
  const guide = page.getByText('공고에 적힌 건강 표현이에요. 눌러서 뜻을 볼 수 있어요.');
  for (const [name, response] of [['empty', { status: 200, json: [] }], ['error-503', { status: 503, json: {} }], ['error-401', { status: 401, json: {} }]]) {
    notes = response; noteRequests = 0;
    await page.goto(origin + '/animals/35798');
    await page.getByText(animal.specialMark).waitFor();
    while (noteRequests === 0) await page.waitForTimeout(20);
    await page.waitForTimeout(200);
    assert(await guide.count() === 0 && await chip('심장사상충 양성').count() === 0, `${name}-no-chips`);
    assert(page.url().endsWith('/animals/35798') && await page.getByRole('heading', { name: '특징' }).isVisible(), `${name}-page-stays`);
  }

  // 특이사항이 없는 공고는 풀이를 묻지 않는다.
  current = { ...animal, specialMark: undefined }; noteRequests = 0;
  await page.goto(origin + '/animals/35798');
  await page.getByRole('heading', { name: '비슷한 동물' }).waitFor();
  await page.waitForTimeout(200);
  assert(noteRequests === 0, 'no-special-mark-no-request');

  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return { checks };
}

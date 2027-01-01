async (page, origin) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const photo = 'tests/fixtures/lost-search.png';
  const endpoint = '**/api/v1/animals/lost-candidates';
  const protectedCard = { animal: { id: 77, species: 'DOG', breed: '믹스견', gender: 'MALE', status: 'PROTECT', happenDate: '2026-09-10', happenPlace: '상주시 동문동', shelterName: '테스트 동물보호센터', imageUrl: '/src/assets/image-placeholder.svg' }, shelterPhone: '02-000-0000', matchedEvidence: ['DISCOVERY_PLACE_TEXT_MATCH'] };
  const adoptedCard = { ...protectedCard, animal: { ...protectedCard.animal, status: 'ADOPTED' } };
  let status = 200, payload = { candidates: [protectedCard] }, delay = 0, requests = [];
  await page.route(endpoint, async route => {
    requests.push(route.request().postData());
    if (delay) await page.waitForTimeout(delay);
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) }).catch(() => {});
  });
  await page.goto(`${origin}/animals/lost`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  check(await page.getByRole('button', { name: '사진으로 후보 찾기' }).isDisabled(), 'photo is required');
  const form = page.locator('form'), results = page.locator('section[aria-labelledby="result-heading"]');
  const layouts = [];
  for (const width of [390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 1080 });
    const bounds = await page.evaluate(() => ({ viewport: innerWidth, body: document.documentElement.scrollWidth }));
    check(bounds.body <= bounds.viewport, `horizontal overflow at ${width}: ${JSON.stringify(bounds)}`);
    if (width >= 1280) {
      const left = await page.locator('#input-heading').boundingBox();
      const right = await page.locator('#result-heading').boundingBox();
      check(Math.abs(left.y - right.y) < 2, `unaligned headings at ${width}`);
    }
    layouts.push(bounds);
  }
  await page.getByLabel('실종동물 사진', { exact: true }).setInputFiles(photo);
  await page.getByAltText('선택한 실종동물 사진').waitFor();
  await page.getByLabel('실종 날짜', { exact: true }).fill('2026-09-08');
  await page.getByLabel('실종 지역', { exact: true }).fill('상주시');
  await page.getByLabel('털색·무늬·특징', { exact: true }).fill('갈색 귀');
  check(!await page.getByLabel('보호소를 떠난 동물도 포함', { exact: true }).isChecked(), 'status option should default to false');
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await page.getByRole('heading', { name: '확인할 후보 1마리' }).waitFor();
  check(requests[0].includes('name="region"') && requests[0].includes('상주시') && requests[0].includes('갈색 귀') && requests[0].includes('2026-09-08'), 'conditions were not transmitted');
  check(requests[0].includes('name="includeAdoptedOrReturned"') && requests[0].includes('false'), 'default status policy was not transmitted');
  check(/name="includeDeceased"\r\n\r\nfalse/.test(requests[0]), 'deceased option default was not transmitted');
  payload = { candidates: [adoptedCard] };
  await page.getByLabel('보호소를 떠난 동물도 포함', { exact: true }).check();
  check(await page.getByRole('heading', { name: '확인할 후보 1마리' }).count() === 0, 'status option did not invalidate old results');
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await page.getByText('입양 완료', { exact: true }).waitFor();
  check(requests[1].includes('name="includeAdoptedOrReturned"') && requests[1].includes('true'), 'expanded status policy was not transmitted');
  check((await page.getByRole('link', { name: '보호소 문의', exact: false }).getAttribute('href')) === 'tel:020000000', 'shelter phone action missing');
  await page.waitForFunction(() => {
    const photo = document.querySelector('img[alt="선택한 실종동물 사진"]')?.parentElement;
    const card = document.querySelector('article');
    return photo && card && Math.abs(photo.getBoundingClientRect().y - card.getBoundingClientRect().y) < 2;
  }, undefined, { timeout: 5000 });
  await page.screenshot({ path: '/tmp/lost-search-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'result mobile overflow');
  await page.screenshot({ path: '/tmp/lost-search-mobile.png', fullPage: true });
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  check(await page.getByRole('button', { name: '사진으로 후보 찾기' }).isDisabled(), 'deleted photo still submittable');
  check(await page.getByRole('heading', { name: '확인할 후보 1마리' }).count() === 0, 'old results remain after deleting photo');
  await page.getByLabel('실종동물 사진', { exact: true }).evaluate(input => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' }));
    input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.getByRole('alert').waitFor();
  check((await page.getByRole('alert').textContent()).includes('5MiB'), 'large file not rejected');
  await page.getByLabel('실종동물 사진', { exact: true }).setInputFiles(photo);
  await page.getByAltText('선택한 실종동물 사진').waitFor();
  status = 503;
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await form.getByRole('button', { name: '다시 시도하기' }).waitFor();
  check(await page.getByAltText('선택한 실종동물 사진').isVisible(), 'photo lost after upstream failure');
  check(await page.getByLabel('실종 지역', { exact: true }).inputValue() === '상주시', 'conditions lost after failure');
  status = 401;
  await form.getByRole('button', { name: '다시 시도하기' }).click();
  await form.getByRole('button', { name: '다시 시도하기' }).waitFor();
  check(page.url().endsWith('/animals/lost'), 'public search redirected to login');
  status = 200; payload = { candidates: [] };
  await form.getByRole('button', { name: '다시 시도하기' }).click();
  await page.getByText('이번 검색에서는 후보를 찾지 못했어요').waitFor();
  payload = { candidates: [adoptedCard] }; delay = 3000;
  const beforeCancel = requests.length;
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await form.getByRole('button', { name: '검색 취소' }).click();
  await page.waitForTimeout(3500);
  check(await page.getByRole('heading', { name: '확인할 후보 1마리' }).count() === 0, 'cancelled request overwrote state');
  check(requests.length === beforeCancel + 1, 'cancel triggered an unintended new request');
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await page.getByLabel('실종 지역', { exact: true }).fill('다른 지역');
  await page.waitForTimeout(3500);
  check(await page.getByRole('heading', { name: '확인할 후보 1마리' }).count() === 0, 'old condition response overwrote state');
  // 찾기를 누르면 결과 제목으로 초점을 옮기고, 결과가 와도 그대로 둔다. 칸에서 Enter로 찾았을 때도 같다.
  const region = page.getByLabel('실종 지역', { exact: true }), found = page.getByRole('heading', { name: '확인할 후보 1마리' });
  const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
  const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  // 미끄러지듯 움직이는 스크롤이 멈출 때까지 기다린 뒤의 위치
  const settled = () => page.evaluate(async () => {
    for (let last = NaN, still = 0; still < 8; last = scrollY) {
      await new Promise(done => requestAnimationFrame(done));
      still = scrollY === last ? still + 1 : 0;
    }
    return scrollY;
  });
  delay = 300;
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await found.waitFor(); await painted();
  check(await focused() === 'result-heading', `focus did not move to results after button: ${await focused()}`);
  await region.fill('상주시'); await region.press('Enter');
  await found.waitFor(); await painted();
  check(await focused() === 'result-heading', `focus did not move to results after Enter: ${await focused()}`);
  // 기다리는 동안 다른 칸으로 옮겼으면 그 칸에 둔다. 빼앗으면 이어서 쓰는 글자가 사라지고, 휴대폰에서는 화면도 결과로 끌려간다.
  delay = 2000; await region.fill('문경시');
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await region.click();
  const scrolled = await settled();
  check(await results.getByText('닮은 동물을 찾고 있어요').isVisible(), 'results arrived before moving to another field');
  await found.waitFor(); await painted();
  check(await page.evaluate(() => scrollY) === scrolled, 'results scrolled the page away from the field in use');
  await page.keyboard.press('End'); await page.keyboard.type(' 모전동');
  check(await region.inputValue() === '문경시 모전동', `typing was lost when results arrived: ${await region.inputValue()}`);

  // 기다리는 동안: 누른 자리와 상관없이 로딩이 보이고, 결과나 오류도 화면을 움직이지 않고 같은 자리에 나온다.
  const submit = page.getByRole('button', { name: '사진으로 후보 찾기' });
  const card = results.getByText('닮은 동물을 찾고 있어요', { exact: true }).locator('..');
  const box = locator => locator.evaluate(node => { const { top, bottom } = node.getBoundingClientRect(); return { top, bottom, inside: top >= 0 && bottom <= innerHeight }; });
  const headingTop = async () => Math.round((await box(page.locator('#result-heading'))).top);
  // 크롬은 위쪽 높이가 바뀌면 스크롤을 맞춰 밀림을 감춘다. 그렇게 해 주지 않는 브라우저에서도 움직이지 않는지 보려고 끈다.
  await page.addStyleTag({ content: 'html, body { overflow-anchor: none }' });
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
    const at = `at ${viewport.width}`;
    await page.setViewportSize(viewport);
    status = 200; payload = { candidates: [protectedCard] }; delay = 1800;
    await region.fill('상주시'); await submit.scrollIntoViewIfNeeded(); await settled();
    await submit.click();
    const waitingAt = await settled();
    check(await headingTop() === 24, `results are not 24px from the top while waiting ${at}: ${await headingTop()}`);
    check((await box(card)).inside, `loading card is off screen ${at}: ${JSON.stringify(await box(card))}`);
    check(await focused() === 'result-heading', `focus did not move to results while waiting ${at}: ${await focused()}`);
    check((await card.innerText()).includes('보통 3~5초 걸려요.'), `usual waiting time missing ${at}`);
    const ring = await card.locator('.animate-spin').evaluate(node => { const { borderTopColor, borderRightColor } = getComputedStyle(node); return [borderTopColor, borderRightColor]; });
    check(ring[0] !== ring[1], `spinner has one colour, so its turning cannot be seen ${at}: ${ring}`);
    await found.waitFor();
    check(await settled() === waitingAt && await headingTop() === 24, `page moved when results arrived ${at}: ${await headingTop()}`);
    check(await focused() === 'result-heading', `focus left the results ${at}: ${await focused()}`);
    // 초점이 이미 제목에 있어 제목이 바뀌어도 읽히지 않으므로, 알림 영역에서 따로 읽어 준다.
    check((await results.locator('[aria-live="polite"]').textContent()).includes('확인할 후보 1마리를 찾았어요'), `arrival is not announced ${at}`);

    // 카드의 취소에 초점을 둔 채 결과가 오면 버튼이 사라지므로 제목으로 되돌린다.
    delay = 800; await region.fill('문경시'); await submit.click(); await settled();
    await results.getByRole('button', { name: '검색 취소' }).focus();
    await found.waitFor(); await painted();
    check(await focused() === 'result-heading', `focus was lost with the cancel button ${at}: ${await focused()}`);

    // 어느 쪽 취소든 찾기 버튼으로 돌아간다.
    for (const [where, area] of [['card', results], ['form', form]]) {
      delay = 2500; await region.fill(`${where} 취소`); await submit.click(); await settled();
      await area.getByRole('button', { name: '검색 취소' }).click(); await settled();
      check(await submit.evaluate(node => node === document.activeElement), `${where} cancel did not return focus to the search button ${at}: ${await focused()}`);
      check((await box(submit)).inside, `${where} cancel left the search button off screen ${at}`);
      check(await card.count() === 0, `loading card remains after ${where} cancel ${at}`);
    }

    // 오류도 보고 있던 자리에서 이유를 알리고 다시 찾을 수 있다.
    status = 429; delay = 300; await submit.click();
    const retry = results.getByRole('button', { name: '다시 시도하기' });
    await form.getByRole('button', { name: '다시 시도하기' }).waitFor(); await settled();
    check(await retry.count() === 1 && (await box(retry)).inside, `retry is off screen after a failure ${at}`);
    check((await results.innerText()).includes('검색 요청이 많아요'), `failure reason is off screen ${at}`);
    status = 200; await retry.click(); await found.waitFor(); await settled();
    check(await headingTop() === 24, `retry from the results moved the page ${at}: ${await headingTop()}`);
  }
  // 움직임 줄이기를 켠 기기에서는 미끄러지지 않고 바로 옮긴다.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  delay = 1500; await region.fill('상주시'); await submit.scrollIntoViewIfNeeded(); await settled();
  await submit.click(); await painted();
  check(await headingTop() === 24, `reduced motion still slides to the results: ${await headingTop()}`);
  await found.waitFor();
  await page.emulateMedia({ reducedMotion: null });
  return { result: 'PASS', layouts, requests: requests.length, checked: ['required photo', '4 responsive widths', 'column alignment', 'multipart conditions', 'default and expanded status policy', 'status option invalidation', 'phone link', 'delete invalidation', 'oversized file', '503 retry', '401 stays public', 'empty result', 'cancel race', 'condition race', 'result focus', 'loading in view', 'result and failure in place', 'cancel returns to search', 'reduced motion'] };
}

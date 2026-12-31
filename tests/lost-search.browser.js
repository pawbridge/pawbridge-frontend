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
  await page.getByRole('button', { name: '다시 시도하기' }).waitFor();
  check(await page.getByAltText('선택한 실종동물 사진').isVisible(), 'photo lost after upstream failure');
  check(await page.getByLabel('실종 지역', { exact: true }).inputValue() === '상주시', 'conditions lost after failure');
  status = 401;
  await page.getByRole('button', { name: '다시 시도하기' }).click();
  await page.getByRole('button', { name: '다시 시도하기' }).waitFor();
  check(page.url().endsWith('/animals/lost'), 'public search redirected to login');
  status = 200; payload = { candidates: [] };
  await page.getByRole('button', { name: '다시 시도하기' }).click();
  await page.getByText('이번 검색에서는 후보를 찾지 못했어요').waitFor();
  payload = { candidates: [adoptedCard] }; delay = 3000;
  const beforeCancel = requests.length;
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await page.getByRole('button', { name: '검색 취소' }).click();
  await page.waitForTimeout(3500);
  check(await page.getByRole('heading', { name: '확인할 후보 1마리' }).count() === 0, 'cancelled request overwrote state');
  check(requests.length === beforeCancel + 1, 'cancel triggered an unintended new request');
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await page.getByLabel('실종 지역', { exact: true }).fill('다른 지역');
  await page.waitForTimeout(3500);
  check(await page.getByRole('heading', { name: '확인할 후보 1마리' }).count() === 0, 'old condition response overwrote state');
  // 결과가 오면 결과 제목으로 초점을 옮긴다. 칸에서 Enter로 찾았을 때도 같다.
  const region = page.getByLabel('실종 지역', { exact: true }), found = page.getByRole('heading', { name: '확인할 후보 1마리' });
  const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
  const painted = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  delay = 300;
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await found.waitFor(); await painted();
  check(await focused() === 'result-heading', `focus did not move to results after button: ${await focused()}`);
  await region.fill('상주시'); await region.press('Enter');
  await found.waitFor(); await painted();
  check(await focused() === 'result-heading', `focus did not move to results after Enter: ${await focused()}`);
  // 기다리는 동안 다른 칸으로 옮겼으면 그 칸에 둔다. 빼앗으면 이어서 쓰는 글자가 사라지고, 휴대폰에서는 화면도 결과로 끌려간다.
  await region.fill('문경시');
  await page.getByRole('button', { name: '사진으로 후보 찾기' }).click();
  await region.click();
  const scrolled = await page.evaluate(() => scrollY);
  await found.waitFor(); await painted();
  check(await page.evaluate(() => scrollY) === scrolled, 'results scrolled the page away from the field in use');
  await page.keyboard.press('End'); await page.keyboard.type(' 모전동');
  check(await region.inputValue() === '문경시 모전동', `typing was lost when results arrived: ${await region.inputValue()}`);
  return { result: 'PASS', layouts, requests: requests.length, checked: ['required photo', '4 responsive widths', 'column alignment', 'multipart conditions', 'default and expanded status policy', 'status option invalidation', 'phone link', 'delete invalidation', 'oversized file', '503 retry', '401 stays public', 'empty result', 'cancel race', 'condition race', 'result focus'] };
}

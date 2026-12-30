// Touch devices must not keep hover styles after a tap (tailwind hoverOnlyWhenSupported), while mouse devices
// still get them. Controls that only appear on hover (photo delete buttons) stay visible on touch devices.
async (browser, fixture) => {
  const checks = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  const member = { state: { user: { id: 7, name: '로컬 회원', role: 'ROLE_USER', email: 'touch@example.invalid' }, accessToken: 'synthetic-local-token', refreshToken: null }, version: 0 };
  const fixtures = {
    '/api/v1/places/regions': { items: [{ code: '11', name: '서울특별시', placeCount: 57 }], fetchedAt: null, availability: 'READY' },
    '/api/v1/users/me': { code: 200, data: { userId: 7, email: 'touch@example.invalid', name: '로컬 회원', nickname: '로컬 회원', provider: 'KAKAO', role: 'ROLE_USER', createdAt: '2026-09-01T00:00:00' } },
  };
  // 1x1 transparent PNG for the photo preview; the page shows it with an object URL and uploads nothing.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

  async function open(touch, path, signedIn = false) {
    const context = await browser.newContext(touch
      ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1440, height: 1000 } });
    await context.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({ status: 200, json: fixtures[path] ?? { code: 200, data: null } });
    });
    if (signedIn) await context.addInitScript(value => localStorage.setItem('auth-storage', value), JSON.stringify(member));
    const page = await context.newPage();
    await page.goto(fixture.origin + path, { waitUntil: 'load' });
    const hoverCapable = await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
    assert(hoverCapable === !touch, `${touch ? 'touch' : 'mouse'}-context-media`);
    return { page, context };
  }
  const settle = page => page.waitForTimeout(400);

  for (const touch of [false, true]) {
    const label = touch ? 'touch' : 'mouse';

    // A region card gets the hover border only on mouse devices.
    {
      const { page, context } = await open(touch, '/travel');
      const card = page.locator('main a[href*="areaCode=11"]');
      await card.waitFor();
      const border = () => card.evaluate(element => getComputedStyle(element).borderTopColor);
      const before = await border();
      await card.hover();
      await settle(page);
      const after = await border();
      assert(touch ? after === before : after !== before, `${label}-region-card-hover-border`);
      await context.close();
    }

    // The photo delete button is always visible on touch devices and appears on hover on mouse devices.
    {
      // Without boardType the page forwards to the missing-animal report form, so pick the free board.
      const { page, context } = await open(touch, '/community/new?boardType=COMMUNICATION', true);
      await page.locator('input[type="file"]').first().setInputFiles({ name: 'touch.png', mimeType: 'image/png', buffer: png });
      const remove = page.getByRole('button', { name: '사진 1 삭제' });
      await remove.waitFor({ state: 'attached' });
      await settle(page);
      const opacity = () => remove.evaluate(element => getComputedStyle(element).opacity);
      if (touch) {
        assert(await opacity() === '1', 'touch-photo-delete-visible');
      } else {
        assert(await opacity() === '0', 'mouse-photo-delete-hidden-before-hover');
        await page.getByAltText('첨부 1번 미리보기').hover();
        await settle(page);
        assert(await opacity() === '1', 'mouse-photo-delete-visible-on-hover');
      }
      await context.close();
    }
  }

  // 사진과 AI 버튼이 마우스를 올리면 커지는 움직임은, 기기에서 움직임 줄이기를 켜면 나오지 않는다.
  const animal = { id: 1, species: 'DOG', breed: '검수 동물', gender: 'MALE', birthYear: 2025, status: 'PROTECT', shelterName: '검수 보호소', imageUrl: '/favicon.svg' };
  const post = (id, boardType) => ({ id, postId: id, title: `검수 글 ${id}`, content: '검수 본문', boardType, authorId: 8, authorName: '다른 회원', imageUrls: ['/favicon.svg'], createdAt: '2026-10-01T00:00:00' });
  Object.assign(fixtures, {
    '/api/v1/home/videos': { code: 200, data: [] },
    '/api/v1/animals/stats/today': { date: '2026-12-30', rescuedToday: 0, adoptedToday: 0 },
    '/api/v1/animals/stats/status': [],
    '/api/v1/animals': { content: [animal], totalElements: 1, totalPages: 1 },
    '/api/v1/posts/read': { code: 200, data: [post(1, 'PROTECTION'), post(3, 'ADOPTION')] },
    '/api/v1/users/me/wishlists': { code: 200, data: { content: [{ wishlistId: 1, skuId: 101, skuCode: 'SKU-1', productId: 201, productName: '검수 상품', productImageUrl: '/favicon.svg', productStatus: 'ACTIVE', price: 1000, options: {}, createdAt: '2026-09-01T00:00:00' }], page: 0, number: 0, size: 20, totalElements: 1, totalPages: 1 } },
  });
  const growing = [
    ['animal-photo', '/animals', false, page => page.getByAltText('검수 동물 사진')],
    // 커뮤니티는 '보호 동물' 탭에서만 사진 카드로 보인다.
    ['community-photo', '/community', false, page => page.locator('main a[href="/community/1"] div').first(), page => page.getByText('보호 동물', { exact: true }).click()],
    ['adoption-photo', '/adoption', false, page => page.locator('main a[href="/adoption/3"] div div').first()],
    ['wishlist-photo', '/wishlist', true, page => page.getByAltText('검수 상품')],
    ['ai-button', '/', false, page => page.getByRole('button', { name: 'AI에게 물어보기' })],
  ];
  for (const reduced of [false, true]) {
    for (const [name, path, signedIn, find, before] of growing) {
      const { page, context } = await open(false, path, signedIn);
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      if (before) await before(page);
      const target = find(page);
      await target.waitFor().catch(() => { throw new Error(`${name}: not on screen`); });
      await target.hover();
      await page.waitForTimeout(600);
      const scale = await target.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).a);
      assert(reduced ? scale === 1 : scale > 1, `${name}-${reduced ? 'still-with-reduced-motion' : 'grows-on-hover'}: ${scale}`);
      await context.close();
    }
  }
  return { checks };
}

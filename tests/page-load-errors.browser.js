// 서버 오류로 자료를 받지 못한 화면이 "없음"이나 "로그인 필요"로 보이지 않고, 다시 시도로 풀리는지 본다.
// 상세와 수정 화면은 정말 없는 자료(404)일 때만 "찾을 수 없습니다"라고 알린다.
// 마이페이지 안의 목록은 mypage-list-feedback에서, 상세의 색인 제외는 detail-not-found-noindex에서 본다.
// 화면끼리 기대지 않으므로 끝까지 돌린 뒤 실패를 한꺼번에 알린다. 모의 응답만 쓴다.
async (page, origin) => {
  const checks = [], failures = [], pageErrors = [];
  const user = { id: 7, userId: 7, name: '검수회원', nickname: '검수회원', email: 'load@example.invalid', provider: 'LOCAL', role: 'ROLE_SHELTER', careRegNo: '311000000001', createdAt: '2026-09-01T00:00:00' };
  const post = (id, boardType) => ({ id, postId: id, title: `검수 글 ${id}`, content: '검수 본문', boardType, authorId: 7, authorName: '검수회원', imageUrls: [], createdAt: '2026-10-01T00:00:00' });
  const wrap = data => ({ code: 200, data });
  const paged = content => ({ content, totalElements: content.length, totalPages: 1, page: 0, number: 0, size: 20 });
  // failed: 오류 때 나와야 하는 제목. wrong: 오류 때 나오면 안 되는 글. missing: 404일 때 나와야 하는 글(목록은 없음). ready: 받은 뒤 보이는 것.
  const screens = [
    { name: 'registered-animals', path: '/registered-animals', api: '/api/v1/users/me/registered-animals', json: wrap(paged([{ id: 1, breed: '검수 동물', species: 'DOG', gender: 'MALE', status: 'PROTECT' }])),
      failed: '등록한 동물을 불러오지 못했어요', wrong: /총 0마리|아직 등록한 동물이 없습니다/, ready: main => main.getByRole('heading', { name: '검수 동물' }) },
    { name: 'cart', path: '/cart', api: '/api/v1/carts', json: [{ id: 1, skuId: 1, skuCode: 'SKU-1', productId: 1, productName: '검수 상품', productImageUrl: '', price: 9000, quantity: 1, stockQuantity: 5 }],
      failed: '장바구니를 불러오지 못했어요', wrong: /로그인/, ready: main => main.getByRole('button', { name: '주문하기' }) },
    { name: 'community-list', path: '/community', api: '/api/v1/posts/read', json: wrap([post(1, 'COMMUNICATION')]),
      failed: '게시글 목록을 불러오지 못했어요', wrong: /Request failed/, ready: main => main.getByText('검수 글 1').first() },
    { name: 'adoption-list', path: '/adoption', api: '/api/v1/posts/read', json: wrap([post(3, 'ADOPTION')]),
      failed: '입양후기 목록을 불러오지 못했어요', wrong: /Request failed/, ready: main => main.getByText('검수 글 3').first() },
    { name: 'community-detail', path: '/community/1', api: '/api/v1/posts/read/1', json: wrap(post(1, 'COMMUNICATION')),
      failed: '게시글을 불러오지 못했어요', wrong: /찾을 수 없/, missing: '게시글을 찾을 수 없습니다.', ready: main => main.getByRole('heading', { name: '검수 글 1' }) },
    { name: 'adoption-detail', path: '/adoption/3', api: '/api/v1/posts/read/3', json: wrap(post(3, 'ADOPTION')),
      failed: '입양후기를 불러오지 못했어요', wrong: /찾을 수 없/, missing: '입양후기를 찾을 수 없습니다.', ready: main => main.getByRole('heading', { name: '검수 글 3' }) },
    { name: 'community-edit', path: '/community/1/edit', api: '/api/v1/posts/read/1', json: wrap(post(1, 'COMMUNICATION')),
      failed: '게시글을 불러오지 못했어요', wrong: /찾을 수 없/, missing: '게시글을 찾을 수 없습니다.', ready: main => main.getByRole('button', { name: '수정완료' }) },
    { name: 'adoption-edit', path: '/adoption/3/edit', api: '/api/v1/posts/read/3', json: wrap(post(3, 'ADOPTION')),
      failed: '입양후기를 불러오지 못했어요', wrong: /찾을 수 없/, missing: '입양후기를 찾을 수 없습니다.', ready: main => main.getByRole('button', { name: '수정완료' }) },
    { name: 'product-detail', path: '/products/1', api: '/api/v1/products/1', json: { productId: 1, name: '검수 상품', description: '검수', imageUrl: '', status: 'ACTIVE', skus: [{ skuId: 1, skuCode: 'SKU-1', price: 9000, stockQuantity: 5, options: {} }] },
      failed: '상품을 불러오지 못했어요', wrong: /찾을 수 없/, missing: '상품을 찾을 수 없습니다.', ready: main => main.getByRole('heading', { name: '검수 상품' }) },
  ];
  let screen, status = 200;
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/v1/**', route => {
    const path = /^https?:\/\/[^/]+(\/[^?]*)/.exec(route.request().url())[1];
    if (path === '/api/v1/notes/stream') return route.fulfill({ status: 429, headers: { 'retry-after': '300' }, body: '' });
    if (path === '/api/v1/users/me') return route.fulfill({ json: wrap(user) });
    if (path === screen?.api) return status === 200 ? route.fulfill({ json: screen.json }) : route.fulfill({ status, json: { message: '모의 오류' } });
    if (path.startsWith('/api/v1/comments')) return route.fulfill({ json: wrap([]) });
    return route.fulfill({ json: wrap({ content: [], nextCursor: null, unreadCount: 0 }) });
  });
  await page.goto(origin + '/terms');
  await page.evaluate(state => localStorage.setItem('auth-storage', state), JSON.stringify({ state: { user, accessToken: 'test-only-token' }, version: 0 }));
  const main = page.locator('main');
  const retry = main.getByRole('button', { name: '다시 시도', exact: true });
  const step = async (name, run) => { try { await run(); checks.push(name); } catch (error) { failures.push(`${name}: ${error.message.split('\n')[0]}`); } };
  const settled = () => page.waitForFunction(() => !/불러오는 중/.test(document.querySelector('main')?.innerText ?? '불러오는 중') && !document.querySelector('main .animate-spin, .min-h-screen > .animate-spin'));
  const text = async () => (await main.innerText()).replace(/\s+/g, ' ').slice(0, 160);

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (screen of screens) {
      const { name, path, failed, wrong, missing, ready } = screen;
      status = 500;
      await page.goto(origin + path);
      await page.waitForResponse(response => response.url().endsWith(screen.api) || response.url().includes(`${screen.api}?`)); // 자동 재시도까지 끝나야 오류 화면이 나온다.
      await settled();
      await step(`${name}-${width}-says-load-failed`, async () => { if (!await main.getByRole('alert').getByText(failed, { exact: true }).isVisible()) throw new Error(await text()); });
      await step(`${name}-${width}-no-wrong-reason`, async () => { const shown = (await main.innerText()).match(wrong); if (shown) throw new Error(shown[0]); });
      await step(`${name}-${width}-no-overflow`, async () => { if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('overflow'); });
      await step(`${name}-${width}-retry-recovers`, async () => { status = 200; await retry.click({ timeout: 1500 }); await ready(main).waitFor({ timeout: 5000 }); });
      if (!missing || width !== 1440) continue;
      status = 404;
      await page.goto(origin + path);
      await step(`${name}-missing-says-not-found`, () => main.getByText(missing, { exact: true }).waitFor({ timeout: 5000 }));
      await step(`${name}-missing-has-no-retry`, async () => { if (await retry.count()) throw new Error('다시 시도가 보임'); });
    }
  }
  if (pageErrors.length) failures.push('page-errors: ' + pageErrors.join(' | '));
  if (failures.length) throw new Error(`${failures.length} failed\n${failures.join('\n')}`);
  return checks;
}

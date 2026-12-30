// 글쓰기와 수정 화면 네 곳(소통 게시판, 보호 게시판, 입양후기)의 버튼 순서를 본다.
// 넓은 화면은 취소 다음에 등록이 오른쪽 끝에, 좁은 화면은 등록이 위에 온다. 화면마다 순서가 다르면 잘못 누르기 쉽다.
async (page, origin) => {
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  const user = { id: 7, userId: 7, name: '검수회원', nickname: '검수회원', email: 'form@example.invalid', provider: 'LOCAL', role: 'ROLE_USER', createdAt: '2026-09-01T00:00:00' };
  const post = (id, boardType) => ({ id, postId: id, title: `검수 글 ${id}`, content: '검수 본문', boardType, authorId: 7, authorName: '검수회원', imageUrls: [], createdAt: '2026-10-01T00:00:00' });
  const fixtures = {
    '/api/v1/users/me': { code: 200, data: user },
    '/api/v1/posts/read/1': { code: 200, data: post(1, 'COMMUNICATION') },
    '/api/v1/posts/read/3': { code: 200, data: post(3, 'ADOPTION') },
  };
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/v1/**', route => {
    const path = /^https?:\/\/[^/]+(\/[^?]*)/.exec(route.request().url())[1];
    if (path === '/api/v1/notes/stream') return route.fulfill({ status: 429, headers: { 'retry-after': '300' }, body: '' });
    return route.fulfill({ json: fixtures[path] ?? { code: 200, data: { content: [], nextCursor: null, unreadCount: 0 } } });
  });
  await page.goto(origin + '/terms');
  await page.evaluate(state => localStorage.setItem('auth-storage', state), JSON.stringify({ state: { user, accessToken: 'test-only-token' }, version: 0 }));
  const forms = [
    ['community-new', '/community/new?boardType=COMMUNICATION', '등록'],
    ['protected-board-new', '/community/new?boardType=PROTECTION', '등록하기'],
    ['community-edit', '/community/1/edit', '수정완료'],
    ['adoption-new', '/adoption/new', '등록'],
    ['adoption-edit', '/adoption/3/edit', '수정완료'],
  ];
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const [name, path, label] of forms) {
      await page.goto(origin + path);
      const main = page.locator('main');
      const submit = main.getByRole('button', { name: label, exact: true });
      await submit.waitFor();
      const [submitBox, cancelBox] = await Promise.all([submit.boundingBox(), main.getByRole('link', { name: '취소', exact: true }).boundingBox()]);
      if (width === 1920) assert(cancelBox.x + cancelBox.width <= submitBox.x, `cancel-then-submit-${name}`);
      else assert(submitBox.y + submitBox.height <= cancelBox.y, `submit-above-cancel-${name}`);
    }
  }
  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return checks;
}

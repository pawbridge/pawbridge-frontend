// Vite preview (address from the shared runner). All API calls, including mutations, are intercepted.
async (page, origin) => {
  const layouts = [], checks = [], errors = [], unexpected = [], requests = [], writes = [];
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  let role = 'ROLE_ADMIN', wishlist = [], cart = [], orders = [], failMutation = false;
  let pendingMutation = null, holdMutation = false, readMode = 'normal', pendingRead = null;
  const user = () => ({ id: 10, userId: 10, name: '검증회원', nickname: '관리자', email: 'market@example.invalid', provider: 'LOCAL', role, createdAt: '2026-09-01T00:00:00' });
  const wish = (id, status = 'ACTIVE') => ({ wishlistId: id, skuId: id + 100, skuCode: `SKU-${id}`, productId: id + 200, productName: id === 1 ? '가벼운 반려동물 이동 가방 긴 상품명 표시 확인' : `상품 ${id}`, productImageUrl: '/test-market-missing.png', productStatus: status, price: id * 1000, options: { 색상: '노랑' }, createdAt: `2026-09-${String(id).padStart(2, '0')}T00:00:00` });
  const cartItem = (price = 24999, quantity = 2) => ({ id: 1, skuId: 101, skuCode: 'SKU-1', productId: 201, productName: '검증 장바구니 상품', productImageUrl: '', price, quantity, stockQuantity: 20 });
  const order = id => ({ orderId: id, orderUuid: `order-${id}-20260921000000`, totalAmount: id * 1000, status: ['PENDING', 'PAID', 'COMPLETED', 'CANCELLED', 'FAILED'][(id - 1) % 5], receiverName: '검증 수령인', receiverPhone: '01000000000', deliveryAddress: '검증용 주소', createdAt: '2026-09-21T00:00:00', items: [{ productName: `주문상품 ${id}`, skuCode: `SKU-${id}`, price: id * 1000, quantity: 1 }] });
  const seed = () => { wishlist = [wish(1), wish(2, 'SOLD_OUT'), wish(3)]; cart = [cartItem()]; orders = Array.from({ length: 21 }, (_, i) => order(i + 1)); };
  const paged = (items, number, size) => ({ content: items.slice(number * size, (number + 1) * size), page: number, number, size, totalElements: items.length, totalPages: Math.ceil(items.length / size) });
  const handler = async route => {
    const request = route.request(), relative = request.url().replace(/^https?:\/\/[^/]+/, ''), path = relative.split('?')[0];
    const query = relative.split('?')[1] ?? '';
    // Signed-in pages open the note stream and load note notifications; answer both so they stay out of the
    // unexpected list. A 429 with the longest accepted Retry-After (300 s) keeps reconnects rare.
    if (path === '/api/v1/notes/stream') {
      return route.fulfill({ status: 429, headers: { 'retry-after': '300' }, body: '' });
    }
    if (path === '/api/v1/users/me/favorite-animal-notifications') return route.fulfill({ json: { code: 200, data: { content: [] } } });
    if (path === '/api/v1/notes/notifications') {
      return route.fulfill({ json: { code: 200, data: { content: [], nextCursor: null, unreadCount: 0 } } });
    }
    const param = name => decodeURIComponent(query.match(new RegExp(`(?:^|&)${name}=([^&]*)`))?.[1] ?? '');
    requests.push(`${request.method()} ${relative}`);
    if (request.method() === 'GET') {
      if (path === '/api/v1/users/me') return route.fulfill({ json: { code: 200, data: user() } });
      if (['/api/v1/users/me/wishlists', '/api/v1/carts', '/api/v1/orders'].includes(path)) {
        if (readMode === 'hold') await new Promise(resolve => { pendingRead = resolve; });
        if (readMode === 'fail') return route.fulfill({ status: 500, json: { message: '검증 조회 실패' } });
        if (path.includes('wishlists')) {
          assert(param('userId') === '' && param('size') === '20', 'Wishlist request contract');
          return route.fulfill({ json: { code: 200, data: paged(wishlist, Number(param('page')), 20) } });
        }
        if (path === '/api/v1/carts') return route.fulfill({ json: cart });
        assert(param('size') === '10', 'Orders page size');
        return route.fulfill({ json: paged(orders.filter(o => !param('status') || o.status === param('status')), Number(param('page')), 10) });
      }
      if (/^\/api\/v1\/orders\/\d+$/.test(path)) return route.fulfill({ json: { ...order(Number(path.split('/').at(-1))), deliveryStatus: 'READY' } });
    }
    if ((request.method() === 'DELETE' && (/^\/api\/v1\/wishlists\/\d+$/.test(path) || path === '/api/v1/carts')) || (request.method() === 'POST' && path === '/api/v1/carts/items')) {
      writes.push({ method: request.method(), path, body: request.postData() ? request.postDataJSON() : null });
      if (holdMutation) await new Promise(resolve => { pendingMutation = resolve; });
      if (failMutation) return route.fulfill({ status: 400, json: { message: '검증 변경 실패' } });
      if (path.startsWith('/api/v1/wishlists/')) wishlist = wishlist.filter(x => x.wishlistId !== Number(path.split('/').at(-1)));
      else if (path === '/api/v1/carts') cart = [];
      else cart = [cartItem()];
      return route.fulfill({ json: path === '/api/v1/carts/items' ? cart : {} });
    }
    unexpected.push(`${request.method()} ${path}`);
    return route.abort();
  };
  const onError = error => errors.push(error.message);
  const tab = name => page.getByRole('button', { name, exact: false });
  const button = name => page.getByRole('button', { name, exact: true });
  const wishCards = () => page.locator('main div.group').filter({ has: page.locator('h3') });
  const names = () => wishCards().locator('h3').allTextContents();
  const alerts = () => page.evaluate(() => window.__marketAlerts);
  const confirm = value => page.evaluate(value => { window.__marketConfirm = value; }, value);
  // 고르지 않은 체크박스는 네모로 보이고(둥글기가 크면 하나만 고르는 칸처럼 보인다), 다크에서는 속이 바탕처럼 어둡고 테두리가 3:1 이상이어야 한다.
  const checkOpenBox = async (label, box) => {
    for (const dark of [false, true]) {
      await page.evaluate(on => document.documentElement.classList.toggle('dark', on), dark);
      await page.waitForTimeout(350);
      const look = await box.evaluate(el => {
        const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
        const lum = a => a.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        const ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
        let back = [255, 255, 255]; const chain = []; for (let e = el.parentElement; e; e = e.parentElement) chain.unshift(e);
        for (const e of chain) { const c = rgb(getComputedStyle(e).backgroundColor), a = c[3] ?? 1; if (c.length >= 3) back = c.slice(0, 3).map((v, i) => v * a + back[i] * (1 - a)); }
        const style = getComputedStyle(el);
        return { checked: el.checked, round: parseFloat(style.borderTopLeftRadius) / el.offsetWidth, fill: ratio(rgb(style.backgroundColor), back), border: ratio(rgb(style.borderTopColor), back) };
      });
      assert(!look.checked, `${label}: box should start unchecked`);
      assert(look.round <= .3, `${label}: checkbox corner is ${look.round.toFixed(2)} of its width, so it looks like a radio button`);
      if (dark) {
        assert(look.fill <= 1.5, `${label}: unchecked box fill stands out ${look.fill.toFixed(2)}:1 in dark mode and looks selected`);
        assert(look.border >= 3, `${label}: unchecked box border is ${look.border.toFixed(2)}:1 in dark mode`);
      }
    }
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
  };
  // 고른 체크박스의 상자 색은 라이트와 다크 모두 바탕과 3:1 이상이어야 한다(WCAG 1.4.11).
  // 상품 사진 위 상자(이름이 '… 선택')는 정해진 바탕색이 없어, 대비 대신 같은 목록의 다른 상자와 색이 같은지 본다.
  const checkCheckedBoxes = async (label, count) => {
    const boxes = page.locator('main input[type=checkbox]:checked');
    assert(await boxes.count() === count, `${label}: expected ${count} checked boxes, got ${await boxes.count()}`);
    for (const dark of [false, true]) {
      await page.evaluate(on => document.documentElement.classList.toggle('dark', on), dark);
      await page.waitForTimeout(350); // 색 전환이 끝난 뒤에 잰다.
      const colors = await boxes.evaluateAll(all => [...new Set(all.map(el => getComputedStyle(el).backgroundColor))]);
      assert(colors.length === 1, `${label}: checked boxes differ in color: ${colors.join(' / ')}`);
      const ratios = await boxes.evaluateAll(all => all.filter(el => !el.ariaLabel?.endsWith(' 선택')).map(el => {
        const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
        const lum = a => a.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        let back = [255, 255, 255]; const chain = []; for (let e = el.parentElement; e; e = e.parentElement) chain.unshift(e);
        for (const e of chain) { const c = rgb(getComputedStyle(e).backgroundColor), a = c[3] ?? 1; if (c.length >= 3) back = c.slice(0, 3).map((v, i) => v * a + back[i] * (1 - a)); }
        const fore = rgb(getComputedStyle(el).backgroundColor);
        return (Math.max(lum(fore), lum(back)) + .05) / (Math.min(lum(fore), lum(back)) + .05);
      }));
      assert(ratios.every(r => r >= 3), `${label}: checked box contrast ${ratios.map(r => r.toFixed(2)).join(', ')} is below 3:1 in ${dark ? 'dark' : 'light'} mode`);
    }
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
  };
  const open = async selected => {
    await page.evaluate(({ user, selected }) => {
      localStorage.setItem('auth-storage', JSON.stringify({ state: { user, accessToken: 'test-only-token' }, version: 0 }));
      sessionStorage.setItem('mypageActiveTab', selected);
    }, { user: user(), selected });
    requests.length = 0;
    await page.goto(`${origin}/mypage`);
    await tab('프로필 정보').waitFor();
  };
  const finishMutation = async () => {
    assert(pendingMutation !== null, 'Mutation did not reach handler');
    const finish = pendingMutation; pendingMutation = null; holdMutation = false; finish();
  };
  await page.addInitScript(() => {
    window.__marketAlerts = []; window.__marketConfirm = false;
    window.alert = text => window.__marketAlerts.push(text);
    window.confirm = () => window.__marketConfirm;
  });
  page.on('pageerror', onError);
  await page.route('**/api/v1/**', handler);
  await page.route('**/test-market-missing.png', route => route.fulfill({ status: 404, body: '' }));
  try {
    await page.goto(`${origin}/login`);
    for (const width of [1920, 390]) {
      await page.setViewportSize({ width, height: width === 1920 ? 1080 : 844 });
      seed(); await open('profile');
      assert(!requests.some(x => /wishlists|carts|orders/.test(x)), 'Inactive market tab fetched');
      await tab('나의 위시리스트').click(); await wishCards().nth(2).waitFor();
      assert((await names()).join('|') === [wish(3).productName, wish(2).productName, wish(1).productName].join('|'), 'Latest order');
      const sort = page.locator('main select');
      await sort.selectOption('priceAsc'); assert((await names())[0] === wish(1).productName, 'Ascending price');
      await sort.selectOption('priceDesc'); assert((await names())[0] === wish(3).productName, 'Descending price');
      await sort.selectOption('nameAsc'); assert((await names()).join('|') === [wish(1), wish(2), wish(3)].sort((a,b)=>a.productName.localeCompare(b.productName)).map(x=>x.productName).join('|'), 'Name sort');
      await checkOpenBox('Mypage hide sold-out', page.getByLabel('품절 상품 숨기기')); await checkOpenBox('Mypage select all', page.getByLabel(/전체 선택/));
      await page.getByLabel('품절 상품 숨기기').check();
      await wishCards().first().locator('input[type=checkbox]').check();
      await tab('프로필 정보').click(); await tab('나의 위시리스트').click();
      assert(await sort.inputValue() === 'nameAsc' && await page.getByLabel('품절 상품 숨기기').isChecked(), 'Wishlist filters lost across tabs');
      assert(await wishCards().first().locator('input[type=checkbox]').isChecked(), 'Selection lost');
      await page.getByLabel(/전체 선택/).check();
      assert(await wishCards().count() === 2 && await page.getByLabel(/전체 선택/).isChecked(), 'Visible select all');
      await checkCheckedBoxes('Mypage wishlist', 4);
      await page.getByLabel(/전체 선택/).uncheck(); assert(await button('선택 삭제').isDisabled(), 'Empty selection deletion');
      await page.getByLabel('품절 상품 숨기기').uncheck(); assert(await button('품절').isDisabled(), 'Sold-out add enabled');
      await page.waitForFunction(() => [...document.querySelectorAll('main img')].every(i => i.complete && i.naturalWidth > 0));
      assert((await wishCards().first().locator('a').first().getAttribute('href')).startsWith('/products/'), 'Product link');
      await page.mouse.move(0,0); await page.evaluate(() => document.fonts.ready);
      layouts.push({ panel: 'wishlist', width, overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth) });
      await page.screenshot({ path: `/tmp/mypage-market-wishlist-${width}.png`, fullPage: true, animations: 'disabled' });
      await page.goto(`${origin}/wishlist`);
      await checkOpenBox('Wishlist hide sold-out', page.getByLabel('품절 상품 숨기기')); await checkOpenBox('Wishlist select all', page.getByLabel(/전체 선택/));
      await page.getByLabel('품절 상품 숨기기').check(); await page.getByLabel(/전체 선택/).check();
      await checkCheckedBoxes('Wishlist page', 4);
      // 숨김이나 삭제된 상품은 담기 버튼이 막히고 이유를 글자로 보인다.
      wishlist = [wish(4, 'HIDDEN'), wish(5, 'DELETED')]; await open('wishlist'); await wishCards().nth(1).waitFor();
      const stopped = button('판매 중지');
      assert(await stopped.count() === 2 && await stopped.nth(0).isDisabled() && await stopped.nth(1).isDisabled(), 'Hidden or deleted add enabled');
      assert(await button('담기').count() === 0, 'Hidden or deleted shows add');
      // 버튼 글자가 한 줄이어야 한다. 390에서 사진 옆 좁은 칸에 두면 한 자씩 꺾여 높이가 두 배 넘게 컸다.
      assert((await stopped.nth(0).boundingBox()).height < 56, `Stopped label wraps at ${width}`);
      if (width === 390) {
        // 카드가 두 열이 되는 1024에서도 사진 옆 칸이 좁아진다.
        await page.setViewportSize({ width: 1024, height: 844 });
        assert((await stopped.nth(0).boundingBox()).height < 56, 'Stopped label wraps at 1024');
        await page.setViewportSize({ width, height: 844 });
      }
      wishlist = Array.from({ length: 21 }, (_, i) => wish(i + 1)); await open('wishlist');
      await button('다음').click(); await page.getByRole('heading', { name: '상품 21', exact: true }).waitFor();
      await tab('프로필 정보').click(); await tab('나의 위시리스트').click();
      assert(await button('다음').isDisabled(), 'Wishlist page persistence');
      await button('이전').click(); await button('2').click(); await button('1').click();
      checks.push(`wishlist filters, selection, pagination, image fallback / ${width}`);
      seed(); await open('cart'); await button('주문하기').waitFor();
      assert((await page.locator('main').innerText()).includes('52,998원'), 'Cart amount with shipping');
      layouts.push({ panel: 'cart', width, overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth) });
      await page.screenshot({ path: `/tmp/mypage-market-cart-${width}.png`, fullPage: true, animations: 'disabled' });
      await button('주문하기').click(); await page.waitForURL('**/checkout');
      const state = await page.evaluate(() => history.state.usr);
      assert(state.totalProductPrice === 49998 && state.shippingFee === 3000 && state.totalPrice === 52998 && state.cartItems[0].quantity === 2, 'Checkout state');
      cart = [cartItem(25000)]; await open('cart'); await button('주문하기').waitFor();
      assert((await page.locator('main').innerText()).includes('무료'), 'Free shipping boundary');
      await button('주문하기').click(); await page.waitForURL('**/checkout');
      assert((await page.evaluate(() => history.state.usr)).totalPrice === 50000, 'Free shipping total');
      if (width === 390) {
        // 주문 요약이 한 줄을 다 쓰는 태블릿 폭에서도 주문하기 버튼은 요약 칸을 꽉 채운다.
        await page.setViewportSize({ width: 820, height: 1180 });
        await page.goto(`${origin}/cart`); await button('주문하기').waitFor();
        const [filled, room] = await button('주문하기').evaluate(node => [node.offsetWidth, node.parentElement.clientWidth]);
        assert(filled === room, `Cart order button is ${filled}px in a ${room}px column at 820`);
        await page.setViewportSize({ width, height: 844 });
      }
      checks.push(`cart totals, shipping boundary, checkout state / ${width}`);
      seed(); await open('orders'); await button('상세 보기').first().waitFor();
      layouts.push({ panel: 'orders', width, overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth) });
      await page.screenshot({ path: `/tmp/mypage-market-orders-${width}.png`, fullPage: true, animations: 'disabled' });
      await button('다음').click(); await page.getByRole('heading', { name: '주문상품 11', exact: true }).waitFor();
      await tab('프로필 정보').click(); await tab('나의 주문 목록').click();
      assert(await page.getByRole('heading', { name: '주문상품 11', exact: true }).count() === 1, 'Orders page persistence');
      await button('3').click(); await page.getByRole('heading', { name: '주문상품 21', exact: true }).waitFor();
      await button('이전').click(); await page.locator('main select').selectOption('PAID');
      await page.getByRole('heading', { name: '주문상품 2', exact: true }).waitFor();
      assert(requests.some(x => x.includes('status=PAID') && x.includes('page=0')), 'Filter did not reset page');
      await tab('프로필 정보').click(); await tab('나의 주문 목록').click();
      assert(await page.locator('main select').inputValue() === 'PAID', 'Order filter lost');
      await button('상세 보기').first().click(); await page.waitForURL('**/orders/2');
      checks.push(`orders filter, pagination, persistence, detail / ${width}`);
      for (const selected of ['wishlist','cart','orders']) {
        wishlist=[]; cart=[]; orders=[]; await open(selected);
        const text = selected === 'wishlist' ? '찜한 상품이 없습니다.' : selected === 'cart' ? '장바구니가 비어있습니다.' : '주문 내역이 없습니다.';
        await page.getByText(text, { exact: true }).waitFor();
        assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Empty ${selected} overflow`);
      }
    }
    // Confirm/cancel, failure and pending behavior use intercepted mutations only.
    seed(); await open('wishlist'); await wishCards().nth(2).waitFor();
    const before = writes.length;
    await wishCards().first().getByTitle('삭제', { exact: true }).click();
    assert(writes.length === before, 'Cancelled removal wrote');
    await confirm(true); holdMutation=true; failMutation=true;
    await wishCards().first().getByTitle('삭제', { exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('button[title="삭제"]')].every(b=>b.disabled));
    await finishMutation(); await page.waitForFunction(() => window.__marketAlerts.includes('삭제에 실패했습니다.'));
    assert(await wishCards().count() === 3, 'Failed deletion lost item');
    failMutation=false; await wishCards().first().getByTitle('삭제', { exact: true }).click();
    await page.waitForFunction(() => window.__marketAlerts.includes('찜 목록에서 삭제되었습니다.'));
    await page.getByLabel(/전체 선택/).check();
    await button('선택 삭제').click();
    await page.getByText('찜한 상품이 없습니다.', { exact: true }).waitFor();
    assert((await alerts()).includes('선택한 상품이 삭제되었습니다.'), 'Bulk deletion feedback');
    seed(); await open('wishlist'); await wishCards().nth(2).waitFor(); await confirm(true);
    holdMutation=true; failMutation=true;
    await tab('담기').first().click(); await page.waitForFunction(() => [...document.querySelectorAll('main button')].filter(b=>b.innerText.includes('담기')).every(b=>b.disabled));
    assert(JSON.stringify(writes.at(-1).body) === JSON.stringify({ skuId: 103, quantity: 1 }), 'Add payload');
    await finishMutation(); await page.waitForFunction(() => window.__marketAlerts.includes('장바구니 추가에 실패했습니다.'));
    failMutation=false; await tab('담기').first().click(); await page.getByRole('heading', { name: '나의 장바구니', exact: true }).waitFor();
    await button('주문하기').waitFor();
    await confirm(false); const clearBefore=writes.length; await button('장바구니 비우기').click(); assert(writes.length===clearBefore, 'Cancelled cart clear wrote');
    await confirm(true); holdMutation=true; failMutation=true; await button('장바구니 비우기').click();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b=>b.innerText==='장바구니 비우기' && b.disabled));
    await finishMutation();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b=>b.innerText==='장바구니 비우기' && !b.disabled));
    assert(await button('주문하기').count()===1, 'Failed clear lost cart');
    failMutation=false; await button('장바구니 비우기').click(); await page.getByText('장바구니가 비어있습니다.', { exact:true }).waitFor();
    checks.push('mutation cancel, pending, payload, success, failure and refetch');
    for (const selected of ['wishlist','cart','orders']) {
      seed(); readMode='hold'; pendingRead=null; await open(selected);
      const empty=selected==='wishlist'?'찜한 상품이 없습니다.':selected==='cart'?'장바구니가 비어있습니다.':'주문 내역이 없습니다.';
      await page.getByRole('status').filter({ hasText: '불러오는 중입니다.' }).waitFor();
      assert(await page.getByText(empty,{exact:true}).count()===0, 'Loading rendered as empty');
      assert(pendingRead!==null, 'Read not intercepted'); readMode='normal'; pendingRead();
      if(selected==='wishlist') await wishCards().nth(2).waitFor();
      else if(selected==='cart') await button('주문하기').waitFor();
      else await button('상세 보기').first().waitFor();
      readMode='fail'; await open(selected); await button('다시 시도').waitFor();
      assert(await page.getByText(empty,{exact:true}).count()===0, 'Failure rendered as empty');
    }
    readMode='normal'; role='ROLE_USER';
    for (const selected of ['wishlist','cart','orders']) {
      await open(selected);
      assert(await tab('나의 위시리스트').count()===0 && !requests.some(x=>/wishlists|carts|orders/.test(x)), 'Non-admin market access');
    }
    checks.push('empty/loading/error distinction and role/request restrictions');
    assert(errors.length===0 && unexpected.length===0, JSON.stringify({errors,unexpected}));
    return {checks, layouts, mutations:writes.length, pageErrors:errors, unexpectedRequests:unexpected};
  } finally {
    page.off('pageerror',onError); await page.unroute('**/api/v1/**',handler); await page.unroute('**/test-market-missing.png');
  }
}

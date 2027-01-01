import test from 'node:test';
import assert from 'node:assert/strict';
import { describePress, hasConditions, pageKind, pageTarget, UsageSession } from '../src/lib/usageRecords.ts';
import { forwardSiteApi, isSiteApiPath } from '../worker/siteApi.ts';

const SITE = 'https://www.pawbridge.kr';

test('화면 주소를 번호 없는 화면 종류로 바꾼다', () => {
  const kinds = { '/': '/', '/animals': '/animals', '/animals/1187': '/animals/:id', '/animals/1187/': '/animals/:id',
    '/animals/1187/edit': '/animals/:id/edit', '/shelters/448540202600123': '/shelters/:id', '/reports/missing': '/reports/missing',
    '/chats/3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f': '/chats/:id', '/order-complete': '/order-complete', '/%EA%B9%80%EC%B2%A0%EC%88%98/a_b': '/:id/:id' };
  for (const [path, kind] of Object.entries(kinds)) assert.equal(pageKind(path), kind, path);
});

test('공개 상세 화면만 무엇을 보고 있는지 알고, 쪽지·채팅·주문은 번호를 만들지 않는다', () => {
  assert.deepEqual(pageTarget('/animals/1187'), { targetType: 'animal', targetId: '1187' });
  assert.deepEqual(pageTarget('/shelters/448540202600123'), { targetType: 'shelter', targetId: '448540202600123' });
  assert.deepEqual(pageTarget('/travel/2750143'), { targetType: 'place', targetId: '2750143' });
  assert.deepEqual(pageTarget('/community/31'), { targetType: 'post', targetId: '31' });
  assert.deepEqual(pageTarget('/adoption/32'), { targetType: 'post', targetId: '32' });
  assert.deepEqual(pageTarget('/reports/33'), { targetType: 'report', targetId: '33' });
  assert.deepEqual(pageTarget('/products/34'), { targetType: 'product', targetId: '34' });
  for (const path of ['/animals', '/animals/lost', '/notes/5', '/chats/6', '/orders/7']) assert.equal(pageTarget(path), null, path);
});

test('링크는 이름표 없이도 어디로 가는지 알고, 쿼리와 바깥 주소는 남기지 않는다', () => {
  const here = SITE + '/animals?keyword=%EB%B9%84%EB%B0%80';
  assert.deepEqual(describePress({ href: '/animals/1187?returnTo=secret' }, here),
    { targetType: 'animal', targetId: '1187', detail: { to: '/animals/:id' } });
  assert.deepEqual(describePress({ href: SITE + '/shelters' }, here), { detail: { to: '/shelters' } });
  assert.deepEqual(describePress({ href: 'https://outside.invalid/u/kim' }, here), { name: 'external_link' });
  assert.deepEqual(describePress({ href: 'mailto:a@mail.example' }, here), { name: 'mail' });
});

test('쪽지와 채팅으로 가는 링크는 번호를 남기지 않는다', () => {
  assert.deepEqual(describePress({ href: '/notes/55' }, SITE + '/animals/1187'), { detail: { to: '/notes/:id' } });
});

test('동물 화면에서 전화를 누르면 전화번호 대신 어느 동물인지 남긴다', () => {
  assert.deepEqual(describePress({ href: 'tel:02-123-4567' }, SITE + '/animals/1187'),
    { name: 'call', targetType: 'animal', targetId: '1187' });
});

test('버튼은 이름표가 있으면 이름을, 없으면 그 화면의 이름 없는 누름으로 남긴다', () => {
  assert.deepEqual(describePress({ logName: 'favorite' }, SITE + '/animals/1187'),
    { name: 'favorite', targetType: 'animal', targetId: '1187' });
  assert.deepEqual(describePress({}, SITE + '/animals'), {});
});

function session() {
  let clock = 1_000, id = 0;
  const value = new UsageSession(() => clock, () => 'page-' + ++id);
  return { value, after: (seconds: number) => { clock += seconds * 1000; } };
}

test('화면을 옮기면 이전 화면 이름으로 머문 시간을 남기고 새 화면을 연다', () => {
  const { value, after } = session();
  value.open('/animals');
  after(12);
  value.moved();
  value.open('/animals/1187');
  after(3);
  const items = value.take();
  assert.deepEqual(items, [
    { action: 'PAGE_VIEW', page: '/animals', pageId: 'page-1', agoMillis: 15_000 },
    { action: 'PAGE_LEAVE', page: '/animals', pageId: 'page-1', agoMillis: 3_000, detail: { seconds: 12, moved: true } },
    { action: 'PAGE_VIEW', page: '/animals/:id', pageId: 'page-2', agoMillis: 3_000, targetType: 'animal', targetId: '1187', detail: { from: '/animals' } },
  ]);
  assert.deepEqual(value.take(), []);
});

test('다른 탭에 가 있던 시간은 빼고, 돌아오면 이어서 센다', () => {
  const { value, after } = session();
  value.open('/animals/1187');
  after(20); value.hide();
  after(300); value.show();
  after(10); value.open('/animals');
  const leaves = value.take().filter(item => item.action === 'PAGE_LEAVE');
  assert.deepEqual(leaves.map(item => [item.pageId, item.detail]), [
    ['page-1', { seconds: 20, moved: false }], ['page-1', { seconds: 10, moved: false }]]);
});

test('보이지 않는 탭에서 열린 화면은 볼 때부터 세고, 끝까지 보지 않으면 머문 시간이 없다', () => {
  const { value, after } = session();
  value.open('/animals/1187', false);
  after(300); value.show();
  after(7); value.hide();
  value.open('/animals', false);
  after(300); value.hide();
  const leaves = value.take().filter(item => item.action === 'PAGE_LEAVE');
  assert.deepEqual(leaves.map(item => [item.page, item.detail?.seconds]), [['/animals/:id', 7]]);
});

test('가려진 채 닫거나 두 번 가려져도 시간을 다시 세지 않는다', () => {
  const { value, after } = session();
  value.open('/animals');
  after(5); value.hide(); after(60); value.hide();
  value.open('/shelters');
  assert.equal(value.take().filter(item => item.action === 'PAGE_LEAVE').length, 1);
});

test('켜 둔 채 자리를 비워도 한 화면은 모두 합쳐 30분까지만 센다', () => {
  const { value, after } = session();
  value.open('/animals');
  after(25 * 60); value.hide(); value.show();
  after(60 * 60); value.open('/shelters');
  const seconds = value.take().filter(item => item.action === 'PAGE_LEAVE').map(item => item.detail?.seconds);
  assert.deepEqual(seconds, [1500, 300]);
});

test('같은 화면 종류라도 다른 동물이면 새 화면이고, 같은 주소를 다시 열면 이어진다', () => {
  const { value } = session();
  value.open('/animals/1'); value.open('/animals/1'); value.open('/animals/2');
  assert.deepEqual(value.take().filter(item => item.action === 'PAGE_VIEW').map(item => item.targetId), ['1', '2']);
});

test('검색은 같은 조건으로 다시 그려져도 한 번만 남기고 빈 조건은 뺀다', () => {
  const { value } = session();
  value.open('/animals');
  value.search('푸들', { species: 'DOG', region: undefined, breed: '', resultCount: 42 });
  value.search('푸들', { species: 'DOG', region: undefined, breed: '', resultCount: 42 });
  value.search(undefined, { species: 'CAT', resultCount: 0 });
  assert.deepEqual(value.take().filter(item => item.action === 'SEARCH').map(({ searchText, detail }) => ({ searchText, detail })), [
    { searchText: '푸들', detail: { species: 'DOG', resultCount: 42 } },
    { searchText: undefined, detail: { species: 'CAT', resultCount: 0 } }]);
});

test('목록과 상세를 오가거나 결과 수만 바뀌면 새 검색이 아니고, 조건을 바꾸거나 사진으로 다시 찾으면 새 검색이다', () => {
  const { value } = session();
  const count = () => value.take().filter(item => item.action === 'SEARCH').length;
  value.open('/animals'); value.search('푸들', { resultCount: 42 });
  value.open('/animals/1'); value.open('/animals'); value.search('푸들', { resultCount: 43 });
  assert.equal(count(), 1);
  value.search('푸들', { species: 'DOG', resultCount: 40 });
  assert.equal(count(), 1);
  value.open('/animals/lost');
  value.search(undefined, { category: 'photo', resultCount: 5 }, true); value.search(undefined, { category: 'photo', resultCount: 5 }, true);
  assert.equal(count(), 2);
});

test('조건 없이 목록을 열거나 쪽만 넘긴 것은 검색이 아니다', () => {
  assert.equal(hasConditions(new URLSearchParams('')), false);
  assert.equal(hasConditions(new URLSearchParams('page=2&size=20')), false);
  assert.equal(hasConditions(new URLSearchParams('page=2&species=DOG')), true);
});

test('화면을 열기 전의 누름은 버리고, 보내지 못해 쌓여도 서버가 한 번에 받는 50줄을 넘기지 않는다', () => {
  const { value } = session();
  value.press({ logName: 'early' }, SITE + '/');
  value.open('/');
  for (let count = 0; count < 300; count++) value.press({ logName: 'again' }, SITE + '/');
  const items = value.take();
  assert.equal(items.length, 50);
  assert.equal(items.some(item => item.name === 'early'), false);
});

function siteRequest(path: string, init: RequestInit = {}) {
  return new Request(SITE + path, { method: 'POST', body: '{"items":[]}', ...init,
    headers: { origin: SITE, 'content-type': 'application/json', cookie: 'a=1; __Host-pb_visit=v; auth=secret',
      'user-agent': 'Phone', authorization: 'Bearer secret', 'cf-connecting-ip': '203.0.113.9', ...(init.headers as Record<string, string>) } });
}

test('화면 서버는 정한 주소만 백엔드로 넘기고, 방문자 쿠키와 이용 기록의 로그인 토큰 말고는 전하지 않는다', async () => {
  const sent: { url: string; init: RequestInit }[] = [];
  const upstream = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return new Response(null, { status: 204, headers: { 'set-cookie': '__Host-pb_visit=n; Path=/; Secure; HttpOnly', 'x-internal': 'hidden' } });
  }) as unknown as typeof fetch;
  const paths = { '/site-api/usage-records': '/api/v1/usage-records', '/site-api/visits/identity': '/api/v1/visits/identity',
    '/site-api/visits/today': '/api/v1/visits/today' };
  for (const [path, target] of Object.entries(paths)) {
    assert.equal(isSiteApiPath(path), true);
    const response = await forwardSiteApi(siteRequest(path), false, upstream);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('set-cookie'), '__Host-pb_visit=n; Path=/; Secure; HttpOnly');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-internal'), null);
    assert.equal(sent.at(-1)?.url, 'https://api.pawbridge.kr' + target);
  }
  const headers = new Headers(sent[0].init.headers);
  assert.deepEqual([...headers.keys()].sort(), ['authorization', 'content-type', 'cookie', 'origin', 'user-agent']);
  for (const visit of sent.slice(1)) assert.equal(new Headers(visit.init.headers).has('authorization'), false, '방문 집계에는 로그인 토큰을 전하지 않는다');
  assert.equal(headers.get('cookie'), '__Host-pb_visit=v');
  assert.equal(new TextDecoder().decode(sent[0].init.body as ArrayBuffer), '{"items":[]}');
});

test('화면 서버는 다른 사이트, 다른 방식, 없는 주소, 너무 큰 본문, 개발 환경의 요청을 백엔드로 넘기지 않는다', async () => {
  const never = (async () => { throw new Error('넘기면 안 됨'); }) as unknown as typeof fetch;
  const path = '/site-api/usage-records';
  assert.equal((await forwardSiteApi(siteRequest(path, { headers: { origin: 'https://outside.invalid' } }), false, never)).status, 403);
  assert.equal((await forwardSiteApi(new Request(SITE + path, { headers: { origin: SITE } }), false, never)).status, 405);
  assert.equal((await forwardSiteApi(siteRequest('/site-api/users/me'), false, never)).status, 404);
  assert.equal((await forwardSiteApi(siteRequest(path, { body: 'x'.repeat(65_537) }), false, never)).status, 413);
  const unread = siteRequest(path, { headers: { 'content-length': '65537' } });
  assert.equal((await forwardSiteApi(unread, false, never)).status, 413);
  assert.equal(unread.bodyUsed, false, '크다고 밝힌 본문은 읽지 않는다');
  assert.equal((await forwardSiteApi(siteRequest(path), true, never)).status, 404);
  assert.equal(isSiteApiPath('/animals'), false);
});

test('백엔드에 닿지 못하면 화면 서버는 502로 답한다', async () => {
  const down = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
  assert.equal((await forwardSiteApi(siteRequest('/site-api/usage-records'), false, down)).status, 502);
});

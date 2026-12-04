import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTravelRegionCode, isTravelContentId, isPublicTravelRequest, travelListPath, travelImageUrl, travelText, travelConditionsNotice, travelPage, sortTravelRegions, travelPlaceCountLabel, travelTotalPlaceCount, travelVisitItems, travelGalleryImages, travelPhoneLink } from '../src/lib/travel.ts';

test('page URLs are one-based and reject malformed or duplicated values', () => {
  assert.equal(travelPage([]), 0);
  assert.equal(travelPage(['1']), 0);
  assert.equal(travelPage(['3']), 2);
  for (const values of [['0'], ['-1'], ['01'], ['1.5'], ['1', '2'], ['2147483648'], [' 2'], ['2\n'], ['']]) assert.equal(travelPage(values), null);
});
test('back links preserve region and page without route injection', () => {
  assert.equal(travelListPath('11', 2), '/travel?areaCode=11&page=3');
  assert.equal(travelListPath('11', -1), '/travel?areaCode=11');
  assert.equal(travelListPath('evil', 2), '/travel');
  assert.equal(isPublicTravelRequest('/api/v1/places?areaCode=11&page=2', 'get'), true);
});

test('condition notices distinguish uncollected, failed, stale and successfully empty data', () => {
  assert.match(travelConditionsNotice('PREPARING', false) ?? '', /확인 중/);
  assert.match(travelConditionsNotice('FAILED', false) ?? '', /확보하지 못/);
  assert.match(travelConditionsNotice('STALE', true) ?? '', /기존 안내/);
  assert.match(travelConditionsNotice('READY', false) ?? '', /제공된.*없습니다/);
  assert.equal(travelConditionsNotice('READY', true), null);
});

test('region codes reject malformed, duplicate and whitespace values', () => {
  for (const value of ['11', '12', '36110']) assert.equal(isTravelRegionCode(value), true);
  for (const value of ['', '1', '123456', '-1', '1&areaCode=2', '11\n', ' 11']) assert.equal(isTravelRegionCode(value), false, value);
});
test('content IDs preserve all 20 digits and reject route injection', () => {
  assert.equal(isTravelContentId('99999999999999999999'), true);
  for (const value of ['', '1/extra', 'regions', '1\n', '999999999999999999999']) assert.equal(isTravelContentId(value), false, value);
});
test('only exact public travel GET requests bypass login redirect', () => {
  for (const url of ['/api/v1/places', '/api/v1/places?areaCode=1', '/api/v1/places/regions', '/api/v1/places/123']) assert.equal(isPublicTravelRequest(url, 'get'), true, url);
  for (const url of ['/api/v1/places/admin', '/api/v1/places/123/edit', '/api/v1/orders', 'https://example.com/api/v1/places', '/api/v1/places\n']) assert.equal(isPublicTravelRequest(url, 'get'), false, url);
  for (const method of ['post', 'delete', undefined]) assert.equal(isPublicTravelRequest('/api/v1/places', method), false);
});
test('back links keep a valid region without accepting arbitrary destinations', () => {
  assert.equal(travelListPath('36110'), '/travel?areaCode=36110');
  assert.equal(travelListPath('https://example.com'), '/travel');
  assert.equal(travelListPath(''), '/travel');
});
test('only provider-hosted credential-free HTTPS photos are rendered', () => {
  const photo = 'https://tong.visitkorea.or.kr/cms/resource/60/3458860_image2_1.jpg';
  assert.equal(travelImageUrl(photo), photo);
  for (const value of [null, '', '/photo.jpg', 'http://example.com/photo.jpg', 'javascript:alert(1)', 'data:image/svg+xml,test',
    'https://user:password@example.com/a', 'https://example.com/photo.jpg', photo + '?token=secret', photo + '#fragment',
    photo.replace('tong.visitkorea.or.kr', 'tong.visitkorea.or.kr.evil.example'), photo.replace('https:', 'http:')]) assert.equal(travelImageUrl(value), null);
});
test('text preserves conditions and leaves HTML inert for React text rendering', () => {
  assert.equal(travelText(' 개만 가능<br />목줄 필수 '), '개만 가능\n목줄 필수');
  assert.equal(travelText('<script>alert(1)</script>'), '<script>alert(1)</script>');
  assert.equal(travelText(null), '');
});

test('regions follow the customary administrative order and keep unknown codes last in API order', () => {
  const regions = ['12', '11', '99', '50', '36110', '26', '51', '41', '98'].map(code => ({ code, name: code }));
  assert.deepEqual(sortTravelRegions(regions).map(region => region.code), ['11', '26', '36110', '41', '51', '12', '50', '99', '98']);
});

test('place counts read as Korean labels and drop out when an older API omits them', () => {
  assert.equal(travelPlaceCountLabel(1234), '장소 1,234곳');
  assert.equal(travelPlaceCountLabel(0), '장소 0곳');
  for (const value of [undefined, null, -1, 1.5, Number.NaN]) assert.equal(travelPlaceCountLabel(value), null, String(value));
  assert.equal(travelTotalPlaceCount([{ code: '11', name: '서울', placeCount: 58 }, { code: '26', name: '부산', placeCount: 30 }]), 88);
  assert.equal(travelTotalPlaceCount([{ code: '11', name: '서울', placeCount: 58 }, { code: '26', name: '부산' }]), null);
  assert.equal(travelTotalPlaceCount([]), null);
});

const emptyVisit = {
  contentTypeId: '12', informationCenter: null, openPeriod: null, usageHours: null, restDate: null, parking: null, parkingFee: null,
  usageFee: null, reservation: null, ageRange: null, experienceGuide: null, usageSeason: null, scale: null, estimatedDuration: null,
  discountInformation: null, additionalItems: [], status: 'READY', fetchedAt: '2026-11-11T05:00:10Z',
};

test('visit information keeps the approved order, skips empty values and folds provider extras into their slots', () => {
  const items = travelVisitItems({
    ...emptyVisit, usageHours: '09:00<br>17:30', restDate: '  ', parking: '가능', informationCenter: '032-937-0125', experienceGuide: '템플스테이',
    additionalItems: [
      { name: '화장실', text: '있음' }, { name: '입 장 료', text: '무료' }, { name: '주차요금', text: '소형 2,000원' },
      { name: null, text: '이름 없는 항목' }, { name: '빈 값', text: ' ' },
    ],
  });
  assert.deepEqual(items.map(item => [item.label, item.text]), [
    ['이용 시간', '09:00\n17:30'], ['입장료', '무료'], ['주차', '가능'], ['주차 요금', '소형 2,000원'],
    ['문의', '032-937-0125'], ['체험 안내', '템플스테이'], ['화장실', '있음'],
  ]);
  assert.deepEqual(travelVisitItems({ ...emptyVisit, usageFee: '무료', additionalItems: [{ name: '입장료', text: '무료' }] }).map(item => item.label), ['이용 요금']);
  assert.deepEqual(travelVisitItems(null), []);
  assert.deepEqual(travelVisitItems(undefined), []);
});

test('gallery shows the representative photo first, then allowed provider photos once each', () => {
  const photo = (id: number) => `https://tong.visitkorea.or.kr/cms/resource/${id}/${id}_image2_1.jpg`;
  const place = { contentId: '1', title: '장소', address: null, imageUrl: photo(1) };
  const image = (url: string | null, thumbnailUrl: string | null, copyrightType: string) => ({ originalUrl: url, thumbnailUrl, name: null, copyrightType });
  assert.deepEqual(travelGalleryImages(place, [
    image(photo(2), photo(20), 'Type1'), image(photo(1), photo(10), 'Type3'), image(photo(3), null, 'Type2'),
    image('https://example.com/4.jpg', null, 'Type1'), image(photo(5), 'https://example.com/5.jpg', 'Type3'),
  ]), [
    { url: photo(1), thumbnailUrl: photo(1) }, { url: photo(2), thumbnailUrl: photo(20) }, { url: photo(5), thumbnailUrl: photo(5) },
  ]);
  assert.deepEqual(travelGalleryImages(place, undefined), [{ url: photo(1), thumbnailUrl: photo(1) }]);
  assert.deepEqual(travelGalleryImages({ ...place, imageUrl: null }, [image(photo(2), null, 'Type1')]), [{ url: photo(2), thumbnailUrl: photo(2) }]);
  assert.deepEqual(travelGalleryImages({ ...place, imageUrl: 'https://example.com/1.jpg' }, []), []);
});

test('the first phone number in contact text becomes a tel link and the rest stays text', () => {
  assert.deepEqual(travelPhoneLink('망상관광안내소 033-530-2800'), { before: '망상관광안내소 ', number: '033-530-2800', href: 'tel:0335302800', after: '' });
  assert.deepEqual(travelPhoneLink('033-640-4536~7'), { before: '', number: '033-640-4536', href: 'tel:0336404536', after: '~7' });
  assert.deepEqual(travelPhoneLink('1588-1234 (평일)'), { before: '', number: '1588-1234', href: 'tel:15881234', after: ' (평일)' });
  for (const value of ['홈페이지 참조', '1330', '2026-11-30', '02-1234-56789', '']) assert.equal(travelPhoneLink(value), null, value);
});

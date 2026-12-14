import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTravelRegionCode, isTravelContentId, isPublicTravelRequest, travelListPath, travelImageUrl, travelText, travelConditionsNotice, travelPage, sortTravelRegions, travelPlaceCountLabel, travelTotalPlaceCount, travelVisitItems, travelGalleryImages, travelPhoneLink, travelListText, travelCompanionBadges } from '../src/lib/travel.ts';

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

test('list fields break before run-together bullets, notes and headings but keep ranges, parentheses and routes whole', () => {
  // Provider values as collected in 2026-12; the collector drops their original line breaks.
  assert.equal(travelListText('- 맹견의 경우, 입마개 착용 필수- 배변봉투 지참 및 배변처리 필수'), '- 맹견의 경우, 입마개 착용 필수\n- 배변봉투 지참 및 배변처리 필수');
  assert.equal(travelListText('[주제원(온실, 주제정원)]- 평시(3월~10월) 09:30~18:00 (입장마감 17:00)- 동절기(11월~2월) 09:30~17:00 (입장마감 16:00)'),
    '[주제원(온실, 주제정원)]\n- 평시(3월~10월) 09:30~18:00 (입장마감 17:00)\n- 동절기(11월~2월) 09:30~17:00 (입장마감 16:00)');
  assert.equal(travelListText('[하절기] 10:00~19:00 [동절기] 10:00~17:00'), '[하절기] 10:00~19:00\n[동절기] 10:00~17:00');
  assert.equal(travelListText('입장료- 성인 19,000원- 중/고등 16,000원※ 단체 할인'), '입장료\n- 성인 19,000원\n- 중/고등 16,000원\n※ 단체 할인');
  assert.equal(travelListText('반려견 동반 가능합니다.*반려견 목줄 필수'), '반려견 동반 가능합니다.\n*반려견 목줄 필수');
  assert.equal(travelListText('목줄 착용 필수입니다. / 1인 당 2마리'), '목줄 착용 필수입니다.\n1인 당 2마리');
  assert.equal(travelListText('09:00~17:00-입장 마감 16:00'), '09:00~17:00\n- 입장 마감 16:00');
  assert.equal(travelListText('안내-- 해변산책'), '안내\n- 해변산책');
  assert.equal(travelListText('가능<br><br>요금 무료'), '가능\n요금 무료');
  assert.equal(travelListText('준비물\n-\n목줄'), '준비물\n- 목줄');
  assert.equal(travelListText('[안내]\n-\n※ 우천 시 휴장'), '[안내]\n※ 우천 시 휴장');
  // Two parking items run together only in the parking field.
  assert.equal(travelListText('가능요금 (무료)', { parking: true }), '가능\n요금 (무료)');
  assert.equal(travelListText('가능 (소형 100대)요금 (무료)', { parking: true }), '가능 (소형 100대)\n요금 (무료)');
  assert.equal(travelListText('가능요금 (무료)'), '가능요금 (무료)');
  for (const value of [
    '동절기(11월 중순- 3월 중순)', '가야산생태탐방원 2동 (자연의집 - 반려견 전용실)에서만 동반 가능',
    '- 오프리시 공간 외 산책줄 착용 (※ 박물관동 동반 입장 시, 강아지 매너벨트 필수 착용)', '주차장 - 계류정원 - 하늘연못정원 - 봄정원',
    '매일 10:00 - 22:00', '08:00-21:00', '10:00-익일 02:00', '09:00 - 익일 02:00', '11월 중순 - 3월 중순', '1/1 - 12/31', '3.1 - 10.31',
    '예약 051-519- 3500~1', '판교로 12- 3', '10,000원 - 15,000원', '3월 - 5월', '1 - 2층', '3 - 5명', 'e- mail', '5*3m', '-', '',
  ]) assert.equal(travelListText(value), value, value);
  assert.equal(travelListText(null), '');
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
    ...emptyVisit, usageHours: '09:00<br>17:30', restDate: '  ', parking: '가능요금 (무료)', informationCenter: '관리사무소 032-937-0125- 매표소 032-937-0126',
    experienceGuide: '템플스테이',
    additionalItems: [
      { name: '화장실', text: '있음- 장애인 화장실 있음' }, { name: '입 장 료', text: '무료' }, { name: '주차요금', text: '소형 2,000원' },
      { name: null, text: '이름 없는 항목' }, { name: '빈 값', text: ' ' },
    ],
  });
  assert.deepEqual(items.map(item => [item.label, item.text]), [
    ['이용 시간', '09:00\n17:30'], ['입장료', '무료'], ['주차', '가능\n요금 (무료)'], ['주차 요금', '소형 2,000원'],
    // Contact text is not split: only its first number becomes a link.
    ['문의', '관리사무소 032-937-0125- 매표소 032-937-0126'], ['체험 안내', '템플스테이'], ['화장실', '있음\n- 장애인 화장실 있음'],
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
  // The character before the number stays in the text; a number glued to a longer digit run is skipped, not cut.
  assert.deepEqual(travelPhoneLink('전화:033-530-2800'), { before: '전화:', number: '033-530-2800', href: 'tel:0335302800', after: '' });
  assert.deepEqual(travelPhoneLink('1033-530-2800 또는 (033-640-4536)'),
    { before: '1033-530-2800 또는 (', number: '033-640-4536', href: 'tel:0336404536', after: ')' });
  for (const value of ['홈페이지 참조', '1330', '2026-11-30', '02-1234-56789', '12033-530-2800', '']) assert.equal(travelPhoneLink(value), null, value);
});

test('list cards show the companion area with the breed rule, ask to check when the area is unknown and stay quiet for older APIs', () => {
  assert.deepEqual(travelCompanionBadges({ companionArea: 'ALL', breedRule: 'ALL_BREEDS' }), ['전 구역 동반', '전 견종']);
  assert.deepEqual(travelCompanionBadges({ companionArea: 'PARTIAL', breedRule: 'CONDITIONAL' }), ['일부 구역 동반', '견종 조건 있음']);
  assert.deepEqual(travelCompanionBadges({ companionArea: 'ALL', breedRule: null }), ['전 구역 동반']);
  assert.deepEqual(travelCompanionBadges({ companionArea: null, breedRule: 'ALL_BREEDS' }), ['동반 조건 확인 필요']);
  assert.deepEqual(travelCompanionBadges({ companionArea: 'SOMEDAY' as never, breedRule: 'MAYBE' as never }), ['동반 조건 확인 필요']);
  assert.deepEqual(travelCompanionBadges({ companionArea: 'PARTIAL', breedRule: 'MAYBE' as never }), ['일부 구역 동반']);
  assert.deepEqual(travelCompanionBadges({}), []);
});

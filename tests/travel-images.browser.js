// Frontend-only image rendering contract. API and image responses are synthetic.
// No TourAPI key, real API, Java server or remote photo download is used.
async (page, origin) => {
  const checks = [];
  const check = (value, name) => { if (!value) throw new Error(name); checks.push(name); };
  const imageUrl = 'https://tong.visitkorea.or.kr/cms/resource/1/fixture.jpg';
  const place = {contentId:'123',title:'이미지 검증용 가상 장소',address:'테스트 지역',imageUrl};
  const fetchedAt = '2026-09-11T00:00:00Z';
  const photoUrl = n => `https://tong.visitkorea.or.kr/cms/resource/${n}/fixture${n}.jpg`;
  const gallery = {contentId:'125',title:'사진 여러 장 가상 장소',address:'테스트 지역',imageUrl:photoUrl(1)};
  const conditions = {areas:null,allowedAnimals:null,requirements:null,otherInformation:null,risks:null,facilities:null,providedItems:null};
  // Provider list text whose line breaks the collector dropped (real 2026-12 values).
  const galleryConditions = {...conditions,requirements:'- 맹견의 경우, 입마개 착용 필수- 배변봉투 지참 및 배변처리 필수',otherInformation:'입장료- 성인 19,000원※ 단체 할인'};
  const visitInformation = {contentTypeId:'12',informationCenter:'문의처 032-937-0125',openPeriod:null,usageHours:'09:00~17:30',restDate:null,
    parking:'가능<br>요금 소형 2,000원',parkingFee:null,usageFee:null,reservation:null,ageRange:null,experienceGuide:null,usageSeason:null,scale:null,
    estimatedDuration:null,discountInformation:null,additionalItems:[{name:'입장료',text:'무료'}],status:'READY',fetchedAt};
  // Eight photos: enough that the thumbnail strip must scroll inside itself at phone widths.
  const images = [1,2,3,4,5,6,7,8].map(n => ({originalUrl:photoUrl(n),thumbnailUrl:photoUrl(n),name:null,copyrightType:n % 2 ? 'Type1' : 'Type3'}));
  const checkFooter = async label => {
    const notice = '반려동물 동반여행 정보는 한국관광공사 TourAPI를 활용합니다.';
    check(await page.getByText(notice, {exact:true}).count() === 1
      && await page.locator('footer').getByText(notice, {exact:true}).count() === 1, label + ': attribution appears once in shared footer');
    check(await page.getByText(/수집 시각|관광정보·사진 제공:|사진 제공|\d+년 \d+월 \d+일 기준/).count() === 0, label + ': collection timestamps and old source block absent');
    check(await page.locator('footer').getByRole('link', {name:'한국관광공사 TourAPI',exact:true}).getAttribute('href') === 'https://api.visitkorea.or.kr/', label + ': provider link retained');
  };
  // Photo fallback text must stay readable (WCAG 1.4.3, 4.5:1 for 14px text) in both themes.
  const checkFallbackContrast = async (text, label) => {
    for (const dark of [false, true]) {
      await page.evaluate(on => document.documentElement.classList.toggle('dark', on), dark);
      const ratio = await page.getByText(text, {exact:true}).first().evaluate(el => {
        const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
        const lum = a => a.slice(0,3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126,.7152,.0722][i], 0);
        let back = [255,255,255];
        const chain = []; for (let e = el; e; e = e.parentElement) chain.unshift(e);
        for (const e of chain) { const c = rgb(getComputedStyle(e).backgroundColor); const a = c[3] ?? 1; if (c.length >= 3) back = c.slice(0,3).map((v, i) => v * a + back[i] * (1 - a)); }
        const fore = rgb(getComputedStyle(el).color);
        return (Math.max(lum(fore), lum(back)) + .05) / (Math.min(lum(fore), lum(back)) + .05);
      });
      check(ratio >= 4.5, `${label} text contrast ${ratio.toFixed(2)}:1 is at least 4.5:1 in ${dark ? 'dark' : 'light'} mode`);
    }
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
  };
  let failImage = false;
  const failing = new Set();
  await page.route('**/cms/resource/**', route => failImage || failing.has(new URL(route.request().url()).pathname)
    ? route.fulfill({status:404,body:''})
    : route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#9ac5ae"/></svg>'}));
  await page.route('**/api/v1/**', route => {
    const path = '/api/v1/' + route.request().url().split('/api/v1/')[1].split('?')[0];
    if (path === '/api/v1/places/regions') return route.fulfill({json:{items:[{code:'11',name:'서울'}],fetchedAt}});
    if (path === '/api/v1/places') return route.fulfill({json:{areaCode:'11',items:[place,{...place,contentId:'124',title:'사진 없는 장소',imageUrl:null}],previewOnly:true,fetchedAt}});
    if (path === '/api/v1/places/123') return route.fulfill({json:{place,overview:null,conditions,petInformationAvailable:false,source:'KOREA_TOURISM_ORGANIZATION',fetchedAt,petInformationFetchedAt:fetchedAt}});
    if (path === '/api/v1/places/125') return route.fulfill({json:{place:gallery,overview:null,conditions:galleryConditions,petInformationAvailable:false,source:'KOREA_TOURISM_ORGANIZATION',fetchedAt,
      petInformationFetchedAt:fetchedAt,petInformationStatus:'READY',visitInformation,images,imagesStatus:'READY',imagesFetchedAt:fetchedAt}});
    return route.abort();
  });
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(`${origin}/travel?areaCode=11`);
  const photo = page.getByAltText('이미지 검증용 가상 장소 장소 사진');
  await photo.waitFor();
  await photo.evaluate(img => img.decode());
  await checkFooter('list');
  check(await page.locator('figcaption').count() === 0, 'list does not repeat photo captions');
  check(await page.getByText('사진 준비 중',{exact:true}).count() === 1, 'missing photo keeps fallback');
  await checkFallbackContrast('사진 준비 중', 'list missing photo');
  check(await photo.getAttribute('loading') === 'lazy', 'list photo is lazy');
  check(await photo.getAttribute('referrerpolicy') === 'no-referrer', 'photo omits page referrer');
  check(await photo.evaluate(img => getComputedStyle(img).objectFit) === 'contain', 'whole photo and watermark remain visible');
  const box = await photo.boundingBox();
  check(Math.abs(box.width / box.height - 3/2) < .02, 'list photo frame is three by two like provider photos');
  check(await page.getByRole('link',{name:'여행정보 저작권 정책',exact:true}).getAttribute('href') === 'https://api.visitkorea.or.kr/#/useServiceGuide/2', 'official policy link present');
  check(await page.locator('a a').count() === 0, 'card does not nest credit links');
  await page.getByRole('heading',{name:place.title,exact:true}).click();
  await page.waitForURL('**/travel/123?areaCode=11');
  await page.locator('article img').waitFor();
  await checkFooter('detail');
  check(await photo.getAttribute('loading') === 'eager', 'detail photo is eager');
  const detailBox = await photo.boundingBox();
  check(Math.abs(detailBox.width / detailBox.height - 3/2) < .02, 'detail photo frame is three by two');
  check(await page.getByRole('button',{name:/^사진 \d+ 보기$/}).count() === 0
    && await page.getByRole('button',{name:'다음 사진'}).count() === 0, 'a single photo has no thumbnails or paging buttons');
  check(await page.getByText('운영 시간·요금 정보가 아직 없어요. 방문 전 운영처에 확인해 주세요.',{exact:true}).count() === 1, 'missing visit information shows one notice');
  await page.setViewportSize({width:375,height:812});
  check(await page.evaluate(() => document.documentElement.scrollWidth <= 375), 'mobile image and credit do not overflow');
  failImage = true;
  await page.reload();
  await page.getByText('사진을 불러오지 못했어요',{exact:true}).waitFor();
  await checkFooter('detail after photo failure');
  await checkFallbackContrast('사진을 불러오지 못했어요', 'detail failed photo');
  check(await page.locator('figcaption').count() === 0, 'detail does not repeat photo captions');
  check(await page.getByRole('heading',{name:place.title,exact:true}).count() === 1, 'image failure keeps place detail');
  failImage = false;
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(`${origin}/travel/125?areaCode=11`);
  const thumbs = page.getByRole('button',{name:/^사진 \d+ 보기$/});
  await thumbs.first().waitFor();
  const current = async () => (await thumbs.evaluateAll(list => list.map(el => el.getAttribute('aria-current')))).join(',');
  const mainPhoto = page.locator('article').getByAltText(/^사진 여러 장 가상 장소 장소 사진/);
  check(await thumbs.count() === 8, 'representative and provider photos appear once each');
  check(await current() === 'true,,,,,,,', 'first thumbnail is current');
  check(await page.getByText('사진 1 / 8',{exact:true}).getAttribute('aria-live') === 'polite', 'photo position is announced politely');
  check(await page.getByRole('button',{name:'이전 사진'}).isDisabled() && await page.getByRole('button',{name:'다음 사진'}).isEnabled(), 'previous is disabled on the first photo');
  await page.getByRole('button',{name:'다음 사진'}).click();
  await page.getByText('사진 2 / 8',{exact:true}).waitFor();
  check(await mainPhoto.getAttribute('src') === photoUrl(2) && await current() === ',true,,,,,,', 'next shows the second photo and moves the current thumbnail');
  await page.getByRole('button',{name:'사진 8 보기'}).click();
  await page.getByText('사진 8 / 8',{exact:true}).waitFor();
  check(await page.getByRole('button',{name:'다음 사진'}).isDisabled() && await mainPhoto.getAttribute('src') === photoUrl(8), 'a thumbnail selects its photo and next stops at the last one');
  await page.getByRole('button',{name:'사진 7 보기'}).click();
  await page.getByRole('button',{name:'다음 사진'}).focus();
  await page.keyboard.press('Enter');
  await page.getByText('사진 8 / 8',{exact:true}).waitFor();
  check(await page.evaluate(() => document.activeElement?.textContent) === '이전 사진', 'keyboard focus moves to previous when next becomes disabled');
  const visit = page.getByRole('region',{name:'방문 정보'});
  check((await visit.locator('dt').allTextContents()).join(',') === '이용 시간,입장료,주차,문의', 'visit information follows the approved order');
  check(await visit.getByRole('link',{name:'032-937-0125',exact:true}).getAttribute('href') === 'tel:0329370125', 'contact number is a tel link');
  check((await visit.locator('dd').nth(2).innerText()).includes('\n'), 'provider line breaks stay visible');
  check(await visit.getByText('운영 시간과 요금은 바뀔 수 있으니 방문 전 문의처에 확인해 주세요.',{exact:true}).count() === 1, 'visit information asks visitors to confirm changes');
  const petList = page.locator('dt',{hasText:'필수 준비물·이용 조건'}).locator('xpath=ancestor::dl[1]');
  check(await petList.locator('dd').nth(2).innerText() === '- 맹견의 경우, 입마개 착용 필수\n- 배변봉투 지참 및 배변처리 필수', 'run-together pet conditions show one item per line');
  check(await page.getByRole('region',{name:'추가 이용 안내'}).locator('dd').innerText() === '입장료\n- 성인 19,000원\n※ 단체 할인', 'extra conditions show one item per line');
  for (const width of [375, 1440]) {
    await page.setViewportSize({width,height:900});
    const gap = await petList.evaluate(list => {
      const heading = document.getElementById('travel-visit');
      return {bottomBorder:getComputedStyle(list).borderBottomWidth,space:heading.getBoundingClientRect().top - list.getBoundingClientRect().bottom};
    });
    // Figma 103 (2026-12-06): the heading must not sit between two list rules like another row.
    check(gap.bottomBorder === '0px' && Math.abs(gap.space - 32) < 1, `visit heading is set apart from the pet list at ${width}px`);
  }
  await page.setViewportSize({width:1440,height:1000});
  await checkFooter('gallery detail');
  for (const width of [320, 375]) {
    await page.setViewportSize({width,height:812});
    check(await page.evaluate(w => document.documentElement.scrollWidth <= w, width), `gallery detail does not overflow at ${width}px`);
  }
  failing.add(new URL(photoUrl(2)).pathname);
  await page.reload();
  await thumbs.first().waitFor();
  await page.getByRole('button',{name:'다음 사진'}).click();
  await page.getByText('사진을 불러오지 못했어요',{exact:true}).waitFor();
  check(await thumbs.count() === 8 && await page.getByRole('button',{name:'다음 사진'}).isEnabled(), 'one failed photo keeps thumbnails and paging');
  await page.goto(`${origin}/`);
  await page.locator('footer').waitFor();
  await checkFooter('home');
  return {count:checks.length,checks,apiMock:true,imageMock:true,productionDeployment:false};
}

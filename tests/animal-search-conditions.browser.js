// 동물 검색 조건 화면(/animals)의 모의 브라우저 시험. 합성 응답만 쓰고 실제 API, DB, 계정은 쓰지 않는다.
async page => {
  const origin = page.url().match(/^https?:\/\/[^/]+/)[0];
  const checks = [], errors = [], requests = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  let mode = 'normal';
  let releaseCount = null;
  let releaseList = null;
  const animals = Array.from({ length: 3 }, (_, index) => ({
    id: 900 + index, name: `시험 동물 ${index}`, breed: '믹스견', species: 'DOG', gender: 'MALE', status: 'PROTECT',
    shelterId: 1, shelterName: '시험 보호소', imageUrl: '', neuterStatus: 'UNKNOWN', birthYear: 2025, color: '흰색',
    happenDate: '2026-11-01', happenPlace: '시험 장소', noticeStartDate: '2026-11-01', noticeEndDate: '2026-11-20',
    apmsNoticeNo: `시험-시험-2026-0000${index}`, apiSource: 'MANUAL',
  }));
  const page0 = (content, totalElements) => ({ content, totalElements, totalPages: content.length ? 1 : 0, number: 0, size: 20, first: true, last: true, empty: !content.length });
  const handler = async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    if (url.pathname === '/api/v1/animals' && request.method() === 'GET') {
      requests.push(url);
      if (url.searchParams.get('size') === '1') {
        // 모바일 필터 시트의 결과 수 조회. 시험이 문을 열 때까지 응답을 늦출 수 있다.
        if (releaseCount) await releaseCount;
        if (mode === 'count-error') return route.fulfill({ status: 500, json: { message: '시험 오류' } });
        return route.fulfill({ json: page0([animals[0]], 1284) });
      }
      // 목록 응답도 시험이 문을 열 때까지 늦출 수 있다(불러오는 중 화면 확인).
      if (releaseList) await releaseList;
      if (mode === 'error') return route.fulfill({ status: 500, json: { message: '시험 오류' } });
      return route.fulfill({ json: mode === 'empty' ? page0([], 0) : page0(animals, 3) });
    }
    return route.fulfill({ json: [] });
  };
  const listRequest = predicate => page.waitForRequest(request => {
    const url = new URL(request.url());
    return url.pathname === '/api/v1/animals' && url.searchParams.get('size') !== '1' && predicate(url.searchParams);
  });
  const urlParams = () => new URL(page.url()).searchParams;
  const focusedName = () => page.evaluate(() => document.activeElement?.textContent?.trim() || '');
  const onError = error => errors.push(error.message);
  page.on('pageerror', onError);
  await page.route('**/api/v1/**', handler);
  try {
    // PC 1440: 조건 줄
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/animals`);
    await page.getByRole('heading', { name: /검색 결과 3마리/ }).waitFor();
    for (const old of ['특징으로 찾기', '공고번호 조회', '전체 동물', '상세 필터', '품종']) {
      assert(await page.getByRole('button', { name: old, exact: true }).count() === 0, `옛 화면 버튼이 남음: ${old}`);
    }
    assert(await page.getByText('검색 예시').count() === 0, '검색 예시 줄이 남음');
    assert(await page.getByText('선택된 조건').count() === 0, '선택된 조건 줄이 남음');
    assert(await page.getByRole('button', { name: '초기화', exact: true }).count() === 0, '기본 조건에서 초기화가 보임');
    assert(await page.getByRole('radio', { name: '전체', exact: true }).isChecked(), '동물 종류 처음 값이 전체가 아님');
    // 공공데이터가 공고 기간 중에도 "보호중"으로 보내 켜든 끄든 결과가 같던 체크는 없앴다. 요청은 늘 보호중이다.
    assert(await page.getByRole('checkbox', { name: '보호중인 동물만' }).count() === 0, '보호중 체크가 남음');
    assert(requests.at(-1)?.searchParams.get('status') === 'PROTECT', `기본 요청에 보호중이 없음: ${requests.at(-1)?.search}`);
    checks.push('desktop: 옛 탭, 칩, 상세 필터, 보호중 체크 없음, 기본값');

    let request = listRequest(params => params.get('species') === 'DOG');
    // 주소가 바뀐 뒤에 선택 표시가 따라오므로 check 대신 누르고 요청을 기다린다.
    await page.getByRole('radio', { name: '개', exact: true }).click();
    await request;
    await page.waitForFunction(() => document.querySelector('input[type=radio][value=DOG]')?.checked);
    assert(urlParams().get('species') === 'DOG', '동물 종류가 주소에 없음');
    checks.push('desktop: 동물 종류 라디오가 species로 감');

    // 나이 선택창: Esc와 바깥 클릭으로 닫히고 포커스가 버튼으로 돌아온다.
    const ageButton = page.getByRole('button', { name: '나이', exact: true });
    await ageButton.click();
    const ageDialog = page.getByRole('dialog', { name: '나이' });
    await ageDialog.waitFor();
    assert(await ageButton.getAttribute('aria-expanded') === 'true', '나이 버튼 aria-expanded 아님');
    await page.keyboard.press('Escape');
    await ageDialog.waitFor({ state: 'hidden' });
    assert(await focusedName() === '나이', 'Esc 뒤 포커스가 나이 버튼이 아님');
    await ageButton.click();
    await ageDialog.waitFor();
    await page.getByRole('heading', { level: 1 }).click();
    await ageDialog.waitFor({ state: 'hidden' });
    // 바깥 클릭은 브라우저가 포커스를 옮긴 다음 프레임에 버튼으로 돌린다.
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === '나이', null, { timeout: 2000 })
      .catch(() => { throw new Error('바깥 클릭 뒤 포커스가 나이 버튼이 아님'); });
    checks.push('desktop: 선택창 Esc, 바깥 클릭 닫기와 포커스 복귀');

    await ageButton.click();
    await ageDialog.getByRole('checkbox', { name: '1살 미만' }).check();
    await ageDialog.getByRole('checkbox', { name: '7살 이상' }).check();
    request = listRequest(params => params.getAll('ageGroup').length === 2);
    await ageDialog.getByRole('button', { name: '적용', exact: true }).click();
    const ageRequest = await request;
    assert(/ageGroup=UNDER_ONE&ageGroup=SEVEN_PLUS/.test(ageRequest.url()), `나이 요청 모양이 다름: ${new URL(ageRequest.url()).search}`);
    assert(!ageRequest.url().includes('ageGroup%5B'), '나이 요청에 [] 표기가 들어감');
    assert(urlParams().getAll('ageGroup').join() === 'UNDER_ONE,SEVEN_PLUS', '주소에 나이 구간이 반복되지 않음');
    await page.getByRole('button', { name: '나이 2개', exact: true }).waitFor();
    assert(await focusedName() === '나이 2개', '적용 뒤 포커스가 나이 버튼이 아님');
    checks.push('desktop: 나이 두 개가 ageGroup 반복 파라미터로 감');

    await page.getByRole('button', { name: '성별', exact: true }).click();
    const genderDialog = page.getByRole('dialog', { name: '성별' });
    await genderDialog.getByRole('radio', { name: '암컷' }).check();
    request = listRequest(params => params.get('gender') === 'FEMALE');
    await genderDialog.getByRole('button', { name: '적용', exact: true }).click();
    await request;
    await page.getByRole('button', { name: '암컷', exact: true }).waitFor();

    await page.getByRole('button', { name: '지역', exact: true }).click();
    const regionDialog = page.getByRole('dialog', { name: '지역' });
    await regionDialog.getByRole('button', { name: '경기도', exact: true }).click();
    await regionDialog.getByRole('button', { name: '수원시', exact: true }).click();
    request = listRequest(params => params.get('city') === '수원시');
    await regionDialog.getByRole('button', { name: '적용', exact: true }).click();
    const regionRequest = await request;
    assert(new URL(regionRequest.url()).searchParams.get('region') === '경기도', '시도가 요청에 없음');
    await page.getByRole('button', { name: '경기 수원시', exact: true }).waitFor();

    request = listRequest(params => params.get('noticeEndWithinDays') === '7');
    await page.getByRole('checkbox', { name: '공고 7일 안에 끝남' }).click();
    await request;
    await page.getByRole('checkbox', { name: '공고 7일 안에 끝남', checked: true }).waitFor();
    checks.push('desktop: 성별, 지역, 공고 7일');
    await page.screenshot({ path: '/tmp/pawbridge-animal-search-conditions-1440.png', fullPage: false });

    // 처음 조건의 결과는 이미 받아 둔 것을 다시 쓰므로 요청 대신 주소를 기다린다.
    await page.getByRole('button', { name: '초기화', exact: true }).click();
    await page.waitForURL(`${origin}/animals`);
    await page.getByRole('button', { name: '나이', exact: true }).waitFor();
    assert(await page.getByRole('button', { name: '초기화', exact: true }).count() === 0, '초기화 뒤에도 초기화가 보임');
    checks.push('desktop: 초기화는 조건이 있을 때만, 누르면 기본값');

    const search = page.getByRole('searchbox', { name: '동물 특징 또는 공고번호 검색' });
    await search.fill(' 경남-창원1-2026-00260 ');
    request = listRequest(params => params.get('noticeNo') === '경남-창원1-2026-00260');
    await search.press('Enter');
    const noticeRequest = await request;
    assert(!new URL(noticeRequest.url()).searchParams.has('keyword'), '공고번호 조회에 keyword가 같이 감');
    await search.fill('검은 털 흰 가슴 무늬');
    request = listRequest(params => params.get('keyword') === '검은 털 흰 가슴 무늬');
    await page.getByRole('button', { name: '검색', exact: true }).click();
    const keywordRequest = await request;
    assert(!new URL(keywordRequest.url()).searchParams.has('noticeNo'), '특징 검색에 noticeNo가 남음');
    checks.push('desktop: 검색칸 하나에서 공고번호와 특징 자동 구분');

    // 예전 주소의 품종, 숫자 나이는 읽어 적용하고 지울 수 있는 칩으로 보인다.
    request = listRequest(params => params.get('breed') === '푸들' && params.get('minAge') === '2');
    await page.goto(`${origin}/animals?breed=푸들&minAge=2&maxAge=5`);
    await request;
    await page.getByRole('button', { name: '품종 푸들 조건 지우기' }).waitFor();
    await page.getByRole('button', { name: '2~5살 조건 지우기' }).waitFor();
    await page.getByRole('button', { name: '나이', exact: true }).click();
    await page.getByRole('dialog', { name: '나이' }).getByRole('checkbox', { name: '1~6살' }).check();
    request = listRequest(params => params.get('ageGroup') === 'ONE_TO_SIX' && !params.has('minAge'));
    await page.getByRole('dialog', { name: '나이' }).getByRole('button', { name: '적용', exact: true }).click();
    await request;
    assert(!urlParams().has('minAge') && !urlParams().has('maxAge'), '나이 구간을 골랐는데 숫자 나이가 주소에 남음');
    assert(await page.getByRole('button', { name: '2~5살 조건 지우기' }).count() === 0, '숫자 나이 칩이 남음');
    request = listRequest(params => !params.has('breed'));
    await page.getByRole('button', { name: '품종 푸들 조건 지우기' }).click();
    await request;
    assert(!urlParams().has('breed'), '품종 칩을 지웠는데 주소에 남음');
    checks.push('desktop: 예전 breed, minAge, maxAge 칩');

    const sort = page.getByRole('combobox', { name: '검색 결과 정렬' });
    const sortOptions = () => sort.locator('option').allTextContents();
    // 정렬을 고르면 그 값으로 다시 찾고, 결과 수 아래 안내도 고른 순서를 말한다.
    const chooseSort = async (label, value, caption) => {
      const sorted = page.waitForRequest(item => new URL(item.url()).pathname === '/api/v1/animals', { timeout: 5000 });
      await sort.selectOption({ label });
      const sent = new URL((await sorted).url()).searchParams.get('sort');
      assert(sent === value, `${label}이 보낸 정렬: ${sent}`);
      await page.getByText(caption, { exact: true }).waitFor({ timeout: 5000 })
        .catch(() => { throw new Error(`${label}을 골랐는데 안내가 없음: ${caption}`); });
    };
    await page.goto(`${origin}/animals`);
    await page.getByText('최근 접수된 동물부터 보여드려요.', { exact: true }).waitFor();
    await chooseSort('오래 기다린 순', 'happenDate,asc', '발견된 지 오래된 동물부터 보여드려요.');
    await chooseSort('나이 어린순', 'age,asc', '나이가 어린 동물부터 보여드려요.');
    checks.push('desktop: 오래 기다린 순은 발견일 순, 안내 문구는 고른 정렬을 따름');

    // 공고 종료 빠른 순은 공고 7일 조건을 켰을 때만 고를 수 있다. 조건이 없으면 오래 기다린 순과 거의 같은 목록이다.
    assert(!(await sortOptions()).includes('공고 종료 빠른 순'), `조건이 없는데 공고 종료 정렬이 보임: ${await sortOptions()}`);
    await page.goto(`${origin}/animals?noticeEndWithinDays=7`);
    await page.getByRole('heading', { name: /검색 결과 3마리/ }).waitFor();
    assert((await sortOptions()).includes('공고 종료 빠른 순'), `공고 7일 조건에 공고 종료 정렬이 없음: ${await sortOptions()}`);
    await chooseSort('공고 종료 빠른 순', 'noticeEndDate,asc', '공고가 먼저 끝나는 동물부터 보여드려요.');
    // 이미 공유된 주소는 조건이 없어도 같은 순서를 지키고 선택칸에 이름이 보인다.
    request = listRequest(params => params.get('sort') === 'noticeEndDate,asc' && !params.has('noticeEndWithinDays'));
    await page.goto(`${origin}/animals?sort=noticeEndDate,asc`);
    await request;
    const sharedSort = await sort.locator('option:checked').textContent();
    assert(sharedSort === '공고 종료 빠른 순', `예전 정렬 주소의 선택칸: ${sharedSort}`);
    checks.push('desktop: 공고 종료 빠른 순은 공고 7일 조건이나 예전 주소에서만');

    // 보호소에서 들어온 목록은 같은 정렬을 최근 등록순이라고 부르므로 안내도 그 이름을 따른다.
    await page.goto(`${origin}/animals?shelterId=1&intakeFrom=2026-11-01&intakeTo=2026-11-30`);
    await page.getByRole('heading', { name: /검색 결과 3마리/ }).waitFor();
    const shelterCaption = await page.locator('#animal-search-results + p').textContent();
    assert(shelterCaption === '최근 등록된 동물부터 보여드려요.', `보호소 목록의 최근 등록순 안내: ${shelterCaption}`);
    checks.push('desktop: 보호소 목록의 최근 등록순 안내');

    mode = 'empty';
    await page.goto(`${origin}/animals?species=CAT`);
    await page.getByText('검색어를 줄이거나 조건을 바꿔 보세요.', { exact: true }).waitFor();
    mode = 'normal';
    checks.push('desktop: 빈 결과 문구');

    // 목록을 못 불러오면 오류 안내를 보이고, 다시 시도하면 조건을 유지한 채 목록이 나온다.
    // 불러오는 중과 실패했을 때 결과 제목에 "0마리"가 보이면 결과가 없는 것으로 읽힌다.
    const resultHeading = page.locator('#animal-search-results');
    mode = 'error';
    let openList;
    releaseList = new Promise(resolve => { openList = resolve; });
    await page.goto(`${origin}/animals?species=CAT&ageGroup=UNDER_ONE`);
    await page.getByLabel('동물 검색 결과를 불러오는 중').waitFor();
    const loadingTitle = (await resultHeading.textContent()).trim();
    assert(loadingTitle === '검색 결과 불러오는 중', `불러오는 중 결과 제목: ${loadingTitle}`);
    openList();
    releaseList = null;
    await page.getByRole('heading', { name: '검색 결과를 불러오지 못했습니다' }).waitFor();
    const errorTitle = (await resultHeading.textContent()).trim();
    assert(errorTitle === '검색 결과', `불러오지 못했을 때 결과 제목: ${errorTitle}`);
    mode = 'normal';
    request = listRequest(params => params.get('species') === 'CAT' && params.get('ageGroup') === 'UNDER_ONE');
    await page.getByRole('button', { name: '다시 시도' }).click();
    await request;
    await page.getByRole('heading', { name: /검색 결과 3마리/ }).waitFor();
    checks.push('desktop: 불러오는 중과 실패 때 결과 제목에 숫자 없음, 목록 오류 안내와 다시 시도');

    // 모바일 390과 320: 필터 시트
    for (const [width, height] of [[390, 844], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${origin}/animals`);
      await page.getByRole('heading', { name: /검색 결과 3마리/ }).waitFor();
      assert(await page.getByRole('button', { name: '나이', exact: true }).count() === 0, `모바일에 PC 나이 버튼이 보임 / ${width}`);
      const filterButton = page.getByRole('button', { name: /^필터/ });
      assert((await filterButton.textContent()).trim() === '필터', `아무것도 고르지 않았는데 필터 버튼 글자: ${await filterButton.textContent()} / ${width}`);
      await filterButton.click();
      const sheet = page.getByRole('dialog', { name: '필터' });
      await sheet.waitFor();
      let opened;
      releaseCount = new Promise(resolve => { opened = resolve; });
      await sheet.getByRole('checkbox', { name: '1살 미만' }).check();
      const applyButton = sheet.getByRole('button', { name: /^결과/ });
      await applyButton.waitFor();
      assert((await applyButton.textContent()).trim() === '결과 보기', `읽는 중 버튼 글자: ${await applyButton.textContent()} / ${width}`);
      opened();
      releaseCount = null;
      await sheet.getByRole('button', { name: '결과 1,284마리 보기' }).waitFor();
      const countRequest = [...requests].reverse().find(url => url.searchParams.get('size') === '1');
      assert(countRequest.searchParams.get('ageGroup') === 'UNDER_ONE' && countRequest.searchParams.get('page') === '0', `결과 수 요청 조건이 다름 / ${width}`);
      await sheet.getByRole('radio', { name: '수컷' }).check();
      assert(!urlParams().has('ageGroup') && !urlParams().has('gender'), `시트 초안이 바로 적용됨 / ${width}`);
      // 버튼은 화면 안에 있고, 내용만 스크롤된다.
      const box = await sheet.getByRole('button', { name: /^결과/ }).boundingBox();
      assert(box && box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width, `적용 버튼이 화면 밖 / ${width}: ${JSON.stringify(box)}`);
      const resetBox = await sheet.getByRole('button', { name: '초기화', exact: true }).boundingBox();
      assert(resetBox && resetBox.y + resetBox.height <= height, `시트 초기화가 화면 밖 / ${width}`);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `가로 넘침 / ${width}`);
      if (width === 390) await page.screenshot({ path: '/tmp/pawbridge-animal-search-sheet-390.png' });
      await sheet.getByRole('button', { name: '결과 1,284마리 보기' }).waitFor();
      request = listRequest(params => params.get('ageGroup') === 'UNDER_ONE' && params.get('gender') === 'MALE');
      await sheet.getByRole('button', { name: '결과 1,284마리 보기' }).click();
      await request;
      await sheet.waitFor({ state: 'hidden' });
      assert((await filterButton.textContent()).trim() === '필터 2개 적용', `적용 뒤 필터 버튼 글자: ${await filterButton.textContent()} / ${width}`);
      assert(await focusedName() === '필터 2개 적용', `시트를 닫은 뒤 포커스가 필터 버튼이 아님 / ${width}`);
      await page.getByText('수컷, 1살 미만', { exact: true }).waitFor();

      // 결과 수를 못 읽어도 시트는 "결과 보기"로 적용할 수 있다.
      mode = 'count-error';
      await filterButton.click();
      await sheet.waitFor();
      await sheet.getByRole('checkbox', { name: '7살 이상' }).check();
      await page.waitForResponse(response => new URL(response.url()).searchParams.get('size') === '1' && response.status() === 500);
      assert((await sheet.getByRole('button', { name: /^결과/ }).textContent()).trim() === '결과 보기', `결과 수 오류 때 버튼 글자 / ${width}`);
      request = listRequest(params => params.getAll('ageGroup').join(',') === 'UNDER_ONE,SEVEN_PLUS');
      await sheet.getByRole('button', { name: '결과 보기' }).click();
      await request;
      await sheet.waitFor({ state: 'hidden' });
      mode = 'normal';

      // 닫기로 나가면 초안은 버린다.
      await filterButton.click();
      await sheet.waitFor();
      await sheet.getByRole('checkbox', { name: '공고 7일 안에 끝남' }).check();
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
      assert(!urlParams().has('noticeEndWithinDays'), `닫았는데 초안이 적용됨 / ${width}`);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `가로 넘침 / ${width}`);

      // 시트의 초기화 뒤 결과 보기를 누르면 고른 조건이 모두 풀리고 기본 조건(보호중)만 남는다.
      await filterButton.click();
      await sheet.waitFor();
      await sheet.getByRole('button', { name: '초기화', exact: true }).click();
      // 기본 조건 결과는 앞에서 받아 5분 동안 다시 요청하지 않으므로(staleTime) 요청 대신 주소와 버튼 글자로 본다.
      await sheet.getByRole('button', { name: /^결과/ }).click();
      await sheet.waitFor({ state: 'hidden' });
      assert(!urlParams().has('gender') && !urlParams().has('ageGroup') && urlParams().get('status') !== 'ALL', `시트 초기화 뒤에도 조건이 주소에 남음 / ${width}: ${new URL(page.url()).search}`);
      await page.getByRole('button', { name: '필터', exact: true }).waitFor({ timeout: 5000 })
        .catch(async () => { throw new Error(`시트 초기화 뒤 필터 버튼 글자: ${await filterButton.textContent()} / ${width}`); });
      checks.push(`mobile ${width}: 시트 초안, 결과 수와 그 오류, 버튼 화면 안, 닫기는 버림, 초기화는 조건을 모두 풂`);
    }

    // 공고번호 조회 뒤 시트에서 조건을 고르면 PC처럼 기본 조건(보호중) 위에서 일반 검색으로 돌아간다.
    await page.goto(`${origin}/animals?noticeNo=${encodeURIComponent('경남-사천-2026-00027')}`);
    await page.getByRole('heading', { name: /검색 결과 3마리/ }).waitFor();
    await page.getByRole('button', { name: /^필터/ }).click();
    const noticeSheet = page.getByRole('dialog', { name: '필터' });
    await noticeSheet.waitFor();
    assert(await noticeSheet.getByRole('checkbox', { name: '보호중인 동물만' }).count() === 0, '시트에 보호중 체크가 남음');
    await noticeSheet.getByRole('radio', { name: '암컷' }).check();
    request = listRequest(params => params.get('gender') === 'FEMALE');
    await noticeSheet.getByRole('button', { name: /^결과/ }).click();
    const afterNotice = await request;
    assert(new URL(afterNotice.url()).searchParams.get('status') === 'PROTECT', `공고번호 조회 뒤 시트 적용에 보호중이 빠짐: ${new URL(afterNotice.url()).search}`);
    assert(!urlParams().has('noticeNo') && urlParams().get('status') !== 'ALL', `공고번호 조회 뒤 시트 적용 주소: ${new URL(page.url()).search}`);
    checks.push('mobile: 공고번호 조회 뒤 시트 적용은 보호중 유지');
    assert(errors.length === 0, `Page errors: ${errors.join('; ')}`);
    return { checks, total: checks.length, apiRequests: requests.length };
  } finally {
    page.off('pageerror', onError);
    await page.unroute('**/api/v1/**', handler);
  }
}

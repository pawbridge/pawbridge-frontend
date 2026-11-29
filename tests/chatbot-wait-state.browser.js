// 모의 API로 AI 입양 준비 도우미에 질문을 보내고, 답을 기다리는 동안 점 세 개와 기다림 문구가 보이는지,
// 5초가 지나면 문구가 바뀌는지, 답이 오면 기다림 말풍선이 사라지는지 데스크톱과 모바일 너비에서 본다.
// 시간은 가짜 시계로 앞당긴다(실제로 5초를 기다리지 않는다). 30초 시간 초과 문구는 tests/animalChatbotWait.test.ts에서 본다.
async page => {
  const origin = 'http://127.0.0.1:5276';
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  page.on('pageerror', error => pageErrors.push(error.message));
  const animal = {
    id: 35798, species: 'DOG', breed: '믹스견', gender: 'MALE', age: 0, weight: '3.80(Kg)', color: '검정색',
    specialMark: '들개 자견으로 추정', status: 'PROTECT', shelterId: 294, shelterName: '한마음동물병원',
    apmsNoticeNo: '인천-서구-2026-00297', happenPlace: '오류동', happenDate: '2026-06-05',
  };
  const answer = {
    sessionId: 'c0ffee00-0000-4000-8000-000000000002',
    answer: '사람 감기약은 임의로 먹이지 말고 먼저 수의사에게 확인해 주세요.',
    safetyNotice: '이 답변은 일반적인 참고 정보입니다.',
    provider: 'anthropic',
    sources: [],
    healthCards: [],
  };
  // 답을 붙잡아 두었다가 시험이 정한 때에 보낸다.
  let releaseAnswer = null;
  let chatRequests = 0;
  await page.route('**/*', async route => {
    const parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(route.request().url());
    if (!parts) return route.abort('blockedbyclient');
    const hostname = parts[1], path = parts[2] || '/';
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') return route.fallback();
    if (!path.startsWith('/api/v1/')) return route.continue();
    if (path === '/api/v1/animals/35798') return route.fulfill({ status: 200, json: animal });
    if (path === '/api/v1/animals/35798/chat/messages' && route.request().method() === 'POST') {
      chatRequests += 1;
      await new Promise(resolve => { releaseAnswer = resolve; });
      return route.fulfill({ status: 200, json: answer });
    }
    if (path === '/api/v1/animals') return route.fulfill({ status: 200, json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 } });
    return route.fulfill({ status: 503, json: { message: '모의 응답 없음' } });
  });

  const waiting = '답변을 준비하고 있습니다';
  const slow = '자료를 찾아 답을 정리하고 있어요. 조금만 기다려 주세요.';
  const panel = page.locator('section').filter({ hasText: 'AI 입양 준비 도우미' }).last();
  const status = panel.getByRole('status');

  await page.clock.install();
  for (const viewport of [{ name: 'desktop', width: 1920, height: 1080 }, { name: 'mobile', width: 390, height: 844 }]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(origin + '/animals/35798');
    await page.getByRole('button', { name: 'AI 입양 준비 도우미 열기' }).click();
    await panel.getByLabel('질문', { exact: true }).fill('사람 먹는 감기약 반 알 먹여도 되나요');
    await panel.getByRole('button', { name: '질문 보내기' }).click();

    await status.getByText(waiting, { exact: true }).waitFor();
    await page.screenshot({ path: `/tmp/pawbridge-chatbot-wait-${viewport.name}-waiting.png` });
    const dots = status.locator('span[aria-hidden="true"] > span');
    assert(await dots.count() === 3, `${viewport.name}-three-dots`);
    const animation = await dots.first().evaluate(node => getComputedStyle(node).animationName);
    assert(animation !== 'none', `${viewport.name}-dots-move: ${animation}`);
    // 말풍선이 패널 밖으로 넘치지 않는다.
    const statusBox = await status.boundingBox();
    const panelBox = await panel.boundingBox();
    assert(statusBox.x >= panelBox.x && statusBox.x + statusBox.width <= panelBox.x + panelBox.width, `${viewport.name}-status-inside-panel`);

    await page.clock.fastForward(5_100);
    await status.getByText(slow, { exact: true }).waitFor();
    assert(!(await status.getByText(waiting, { exact: true }).isVisible()), `${viewport.name}-waiting-replaced`);
    await page.screenshot({ path: `/tmp/pawbridge-chatbot-wait-${viewport.name}-slow.png` });

    releaseAnswer();
    await panel.getByText(answer.answer).waitFor();
    await status.waitFor({ state: 'detached' });
    assert(true, `${viewport.name}-status-removed-after-answer`);

    // 움직임 줄이기를 켜면 점이 멈춘다.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await panel.getByLabel('질문', { exact: true }).fill('입양 전에 무엇을 확인하면 좋을까요?');
    await panel.getByRole('button', { name: '질문 보내기' }).click();
    await status.getByText(waiting, { exact: true }).waitFor();
    const reduced = await status.locator('span[aria-hidden="true"] > span').first().evaluate(node => getComputedStyle(node).animationName);
    assert(reduced === 'none', `${viewport.name}-dots-still-when-reduced: ${reduced}`);
    releaseAnswer();
    await status.waitFor({ state: 'detached' });
  }

  assert(chatRequests === 4, 'two-questions-per-viewport: ' + chatRequests);
  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' | '));
  return { checks };
}

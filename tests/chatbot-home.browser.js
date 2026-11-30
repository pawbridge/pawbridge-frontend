// 모의 API로 메인 화면의 포우 AI를 열고, 질문이 공고 없는 경로(/api/v1/chat/messages)로 가는지,
// 메인용 부제목과 빈 화면 안내, 대화 저장 안내가 보이는지 데스크톱과 모바일 너비에서 본다.
async page => {
  const origin = 'http://127.0.0.1:5276';
  const checks = [], pageErrors = [];
  const assert = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  page.on('pageerror', error => pageErrors.push(error.message));
  const answer = {
    sessionId: 'c0ffee00-0000-4000-8000-000000000002',
    answer: '입양은 보호소마다 절차가 달라요. 마음에 드는 아이를 보호동물 검색에서 찾은 뒤 보호소에 상담 가능 시간을 먼저 물어보세요.',
    safetyNotice: '이 답변은 일반적인 참고 정보입니다.',
    provider: 'anthropic',
    sources: [],
    healthCards: [],
  };
  const generalBodies = [];
  let animalChatRequests = 0;
  await page.route('**/*', async route => {
    const parts = /^https?:\/\/([^/:]+)(?::\d+)?(\/[^?]*)?/.exec(route.request().url());
    if (!parts) return route.abort('blockedbyclient');
    const hostname = parts[1], path = parts[2] || '/';
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') return route.fallback();
    if (!path.startsWith('/api/v1/')) return route.continue();
    if (path === '/api/v1/chat/messages' && route.request().method() === 'POST') {
      generalBodies.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, json: answer });
    }
    if (/\/chat\/messages$/.test(path)) {
      animalChatRequests += 1;
      return route.fulfill({ status: 500, json: { message: '공고 경로를 쓰면 안 됨' } });
    }
    if (path === '/api/v1/animals') return route.fulfill({ status: 200, json: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 12 } });
    return route.fulfill({ status: 503, json: { message: '모의 응답 없음' } });
  });

  const notice = '대화는 저장되고, 답변을 만들기 위해 외부 AI 서비스로 전달됩니다.';
  const panel = page.locator('section').filter({ hasText: '포우 AI' }).last();

  for (const viewport of [{ name: 'desktop', width: 1920, height: 1080 }, { name: 'mobile', width: 390, height: 844 }]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(origin + '/');
    const button = page.getByRole('button', { name: 'AI에게 물어보기' });
    await button.waitFor();
    assert(await button.isVisible(), `${viewport.name}-button-on-home`);
    await page.screenshot({ path: `/tmp/pawbridge-chatbot-home-${viewport.name}-closed.png` });

    await button.click();
    await panel.getByText('보호동물 입양 준비부터 적응까지 물어보세요').waitFor();
    assert(await panel.getByText('포우 AI가 도와드릴 수 있어요').isVisible(), `${viewport.name}-guide-title`);
    assert(await panel.getByText('입양비 지원', { exact: false }).isVisible(), `${viewport.name}-guide-adoption`);
    assert(await panel.getByText('포우 AI는 보호소가 아니에요', { exact: false }).isVisible(), `${viewport.name}-not-shelter`);
    assert(await panel.getByText('보호동물 검색에서 찾을 수 있어요', { exact: false }).isVisible(), `${viewport.name}-search-hint`);
    assert(!(await panel.getByText('비슷한 아이 찾기', { exact: false }).isVisible()), `${viewport.name}-no-similar-on-home`);
    assert(await panel.getByText(notice).isVisible(), `${viewport.name}-notice`);
    assert(!(await button.isVisible()), `${viewport.name}-button-hidden-while-open`);
    await page.screenshot({ path: `/tmp/pawbridge-chatbot-home-${viewport.name}-guide.png` });

    await panel.getByLabel('질문', { exact: true }).fill('입양하려면 뭘 준비해야 하나요?');
    await panel.getByRole('button', { name: '질문 보내기' }).click();
    await panel.getByText(answer.answer).waitFor();
    await page.screenshot({ path: `/tmp/pawbridge-chatbot-home-${viewport.name}-answered.png` });
    const sent = generalBodies.at(-1);
    assert(sent.question === '입양하려면 뭘 준비해야 하나요?', `${viewport.name}-question-sent: ${JSON.stringify(sent)}`);

    // 같은 대화로 이어 물으면 받은 세션 id를 보낸다.
    await panel.getByLabel('질문', { exact: true }).fill('비용은 얼마나 드나요?');
    await panel.getByRole('button', { name: '질문 보내기' }).click();
    await panel.getByText(answer.answer).nth(1).waitFor();
    assert(generalBodies.at(-1).sessionId === answer.sessionId, `${viewport.name}-session-continued`);

    await panel.getByRole('button', { name: '포우 AI 닫기' }).click();
    await button.waitFor();
  }

  assert(generalBodies.length === 4, 'two-questions-per-viewport: ' + generalBodies.length);
  assert(animalChatRequests === 0, 'no-animal-route: ' + animalChatRequests);
  assert(pageErrors.length === 0, 'no-page-errors: ' + pageErrors.join(' / '));
  return checks;
}

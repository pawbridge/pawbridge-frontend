// 앱의 시작 파일(/assets/index-<해시>.js)을 받지 못하면 빈 화면 대신 안내를 보이고 페이지를 다시 불러온다.
// 배포 직후에는 옛 HTML이 이미 사라진 파일을 찾거나, 새 파일이 아직 모든 서버에 퍼지지 않아 잠깐(재 본 값 약 1분) 404가 난다.
// 시작 파일이 없으면 React도 src/lib/staleChunkReload.ts도 실행되지 않으므로, 이름이 바뀌지 않는 별도 파일로 둔다.
// 앱이 뜬 뒤 화면별 파일을 받지 못하는 경우는 staleChunkReload.ts가 맡는다.
(function () {
  var KEY = 'pawbridge:start-retries';
  // 모두 더하면 90초다. 이 동안 받지 못하면 멈추고 버튼만 남긴다.
  var DELAYS = [1000, 2000, 4000, 8000, 15000, 30000, 30000];

  function isStartFile(target) {
    return target instanceof HTMLScriptElement && target.type === 'module' && target.src.indexOf(location.origin + '/assets/') === 0;
  }

  // 다시 불러온 횟수를 하나 늘리고 기다릴 시간을 돌려준다. 다 썼거나 기록할 곳이 없으면 반복을 막을 수 없으므로 null이다.
  function nextDelay() {
    try {
      var used = Number(sessionStorage.getItem(KEY)) || 0;
      if (used >= DELAYS.length) return null;
      sessionStorage.setItem(KEY, String(used + 1));
      return DELAYS[used];
    } catch (error) {
      return null;
    }
  }

  function forget() {
    try { sessionStorage.removeItem(KEY); } catch (error) { /* 기록한 것이 없다. */ }
  }

  function element(tag, css, text) {
    var node = document.createElement(tag);
    node.style.cssText = css;
    if (text) node.textContent = text;
    return node;
  }

  // CSS 파일도 함께 없을 수 있어 모양을 직접 넣는다. 모양은 components/common/ScreenErrorFallback.tsx와 같다.
  function show(retrying) {
    var dark = document.documentElement.classList.contains('dark');
    var line = dark ? '#333333' : '#E7E5E4';
    var main = element('main', 'box-sizing:border-box;min-height:100vh;padding:96px 16px 16px;font-family:"Noto Sans KR",sans-serif;background:' + (dark ? '#0F0F0F' : '#FFFFFF'));
    var card = element('div', 'box-sizing:border-box;max-width:448px;margin:0 auto;padding:24px;display:flex;flex-direction:column;gap:16px;text-align:center;text-wrap:balance;border-radius:16px;border:1px solid ' + line + ';box-shadow:0 20px 25px -5px rgb(0 0 0 / .1),0 8px 10px -6px rgb(0 0 0 / .1)');
    card.setAttribute('role', retrying ? 'status' : 'alert');
    card.appendChild(element('h1', 'margin:0;font-size:20px;line-height:28px;font-weight:700;color:' + (dark ? '#E7E5E4' : '#30302E'), retrying ? '화면을 불러오고 있습니다' : '화면을 표시하지 못했습니다'));
    card.appendChild(element('p', 'margin:0;font-size:14px;line-height:20px;word-break:keep-all;color:' + (dark ? '#A8A29E' : '#57534E'), retrying ? '필요한 파일을 아직 받지 못해 다시 시도하고 있습니다. 잠시만 기다려 주세요.' : '일시적인 문제일 수 있습니다. 잠시 뒤 새로고침해 주세요.'));
    if (!retrying) {
      var button = element('button', 'min-height:44px;padding:8px 16px;border:0;border-radius:8px;font:500 14px/20px "Noto Sans KR",sans-serif;cursor:pointer;color:#FFFFFF;background:#006CF3', '새로고침');
      button.type = 'button';
      button.addEventListener('click', function () { forget(); location.reload(); });
      card.appendChild(button);
    }
    main.appendChild(card);
    document.body.style.margin = '0';
    document.getElementById('root').replaceChildren(main);
  }

  function recover() {
    var delay = nextDelay();
    show(delay !== null);
    if (delay !== null) setTimeout(function () { location.reload(); }, delay);
  }

  // script의 error와 load는 위로 전달되지 않으므로 내려오는 단계(capture)에서 듣는다. load는 window에는 오지 않는다.
  document.addEventListener('error', function (event) {
    if (!isStartFile(event.target)) return;
    if (document.getElementById('root')) recover();
    else document.addEventListener('DOMContentLoaded', recover);
  }, true);
  document.addEventListener('load', function (event) {
    if (isStartFile(event.target)) forget();
  }, true);
})();

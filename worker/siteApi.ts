// 방문자 쿠키가 화면과 같은 주소(www)에 남도록, 이용 기록과 방문 집계 요청을 받아 백엔드로 넘긴다.
// api에서 준 쿠키는 Safari가 7일로 줄일 수 있다(화면과 IP 대역이 다를 때).
// 정한 주소와 방식만 넘기고, 다른 쿠키는 전하지 않는다. 로그인 토큰은 회원 번호를 남기는 이용 기록에만 전한다.
// 방문자 IP는 같은 도메인 안의 요청이라 Cloudflare가 붙여 보낸다. 백엔드는 이용 기록에 저장하지 않는다.

const API_ORIGIN = 'https://api.pawbridge.kr';
const PREFIX = '/site-api/';
const MAX_BODY_BYTES = 64 * 1024;
const TIMEOUT_MS = 8_000;
const VISITOR_COOKIE = '__Host-pb_visit';

const USAGE_RECORDS = '/site-api/usage-records';

const targets: Record<string, string> = {
  [USAGE_RECORDS]: '/api/v1/usage-records',
  '/site-api/visits/identity': '/api/v1/visits/identity',
  '/site-api/visits/today': '/api/v1/visits/today',
};

export function isSiteApiPath(pathname: string): boolean {
  return pathname.startsWith(PREFIX);
}

export async function forwardSiteApi(request: Request, development: boolean, fetcher: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const target = targets[url.pathname];
  // dev 환경은 운영 API를 부르지 않는다.
  if (!target || development) return answer(404);
  if (request.method !== 'POST') return answer(405, { Allow: 'POST' });
  if (request.headers.get('origin') !== url.origin) return answer(403);

  if (Number(request.headers.get('content-length') ?? '0') > MAX_BODY_BYTES) return answer(413);
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) return answer(413);

  try {
    const response = await fetcher(API_ORIGIN + target, {
      method: 'POST', headers: forwardedHeaders(request, url.pathname === USAGE_RECORDS), body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    const type = response.headers.get('content-type');
    if (type) headers.set('Content-Type', type);
    for (const cookie of response.headers.getSetCookie()) headers.append('Set-Cookie', cookie);
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return answer(502);
  }
}

function forwardedHeaders(request: Request, withMember: boolean): Headers {
  const headers = new Headers();
  for (const name of ['origin', 'user-agent', 'content-type', ...(withMember ? ['authorization'] : [])]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const visitor = (request.headers.get('cookie') ?? '').split(';').map(part => part.trim())
    .filter(part => part.startsWith(VISITOR_COOKIE + '='));
  if (visitor.length) headers.set('cookie', visitor.join('; '));
  return headers;
}

function answer(status: number, headers: Record<string, string> = {}): Response {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

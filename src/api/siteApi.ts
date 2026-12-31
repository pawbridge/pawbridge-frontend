const TIMEOUT_MS = 8000;

/**
 * 방문자 쿠키를 쓰는 요청은 api가 아니라 화면과 같은 주소로 보낸다(worker/siteApi.ts가 백엔드로 넘긴다).
 * 로그인 토큰을 붙이지 않고, 실패해도 로그인 상태에 영향을 주지 않는다.
 */
export async function siteApi(path: string, body?: string): Promise<Response> {
  return fetch(path, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(body && { body, headers: { 'Content-Type': 'application/json' } }),
  });
}

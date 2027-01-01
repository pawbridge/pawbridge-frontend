const TIMEOUT_MS = 8000;

/**
 * 방문자 쿠키를 쓰는 요청은 api가 아니라 화면과 같은 주소로 보낸다(worker/siteApi.ts가 백엔드로 넘긴다).
 * 로그인 토큰은 받은 경우에만 붙이고, 실패해도 로그인 상태에 영향을 주지 않는다.
 * 보던 주소에는 검색어나 채팅방 번호가 있어 화면 서버의 요청 로그에 남지 않도록 싣지 않는다(referrerPolicy).
 * 보내는 도중 화면을 닫아도 끝까지 보낸다(keepalive).
 */
export async function siteApi(path: string, body?: string, accessToken?: string | null): Promise<Response> {
  return fetch(path, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'origin', keepalive: true, signal: AbortSignal.timeout(TIMEOUT_MS),
    body, headers: { ...(body && { 'Content-Type': 'application/json' }), ...(accessToken && { Authorization: `Bearer ${accessToken}` }) },
  });
}

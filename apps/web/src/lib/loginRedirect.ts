/**
 * 로그인 주소의 redirect_to에서 로그인한 뒤 돌아갈 주소를 읽는다.
 * 다른 사이트로 보내는 링크에 쓰이지 않도록 Folioo 안의 주소만 돌려준다.
 */
export function getLoginRedirectUrl({
  search,
  origin,
}: Pick<Location, 'search' | 'origin'>): string | null {
  const redirectTo = new URLSearchParams(search).get('redirect_to');
  if (!redirectTo || !URL.canParse(redirectTo, origin)) return null;

  const url = new URL(redirectTo, origin);
  // 경로가 //로 시작하면 다른 사이트 주소로 읽힐 수 있다.
  if (url.origin !== origin || url.pathname.startsWith('//')) return null;
  // 로그인 화면으로 다시 돌아오지 않게 한다.
  if (/^\/login(\/|$)/.test(url.pathname)) return null;
  return url.href;
}

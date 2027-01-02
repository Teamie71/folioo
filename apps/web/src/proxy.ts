import { NextResponse, type NextRequest } from 'next/server';
import { isMobilePhone } from '@/lib/mobilePhone';

const MOBILE_BLOCKED_PATH = '/mobile-blocked';

/**
 * 모바일 화면이 없는 주소를 휴대폰으로 열면 안내 화면으로 보낸다.
 * PC와 태블릿이 안내 화면을 열면 홈으로 보낸다.
 */
export function proxy(request: NextRequest) {
  const isPhone = isMobilePhone(request.headers.get('user-agent'));
  const isBlockedPage = request.nextUrl.pathname === MOBILE_BLOCKED_PATH;

  if (isPhone && !isBlockedPage) {
    return NextResponse.redirect(new URL(MOBILE_BLOCKED_PATH, request.url));
  }
  if (!isPhone && isBlockedPage) {
    return NextResponse.redirect(new URL('/', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/mobile-blocked',
    // 모바일 화면이 없는 주소. 새로 생기면 여기에 추가한다.
    '/correction/:path+', // 첨삭 만들기, 첨삭 상세
  ],
};

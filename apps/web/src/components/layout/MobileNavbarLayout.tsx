'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { MobileNavbar } from '@/components/bud/Navigation/MobileNavbar';
import { FeedbackRequest } from '@/components/common/FeedbackRequest';
import { LogoutFlow } from '@/components/common/LogoutFlow';
import { useNavigation } from '@/hooks/useNavigation';

/** 구분선 없이 본문과 이어지는 화면 */
const NO_DIVIDER_PATHS = ['/experience', '/experience/list'];

/** 768px 미만에서만 위쪽에 MobileNavbar를 둔다. PC에서는 본문만 보인다. */
export function MobileNavbarLayout({
  children,
  showDivider = true,
  showFeedbackRequest = true,
}: {
  children: ReactNode;
  showDivider?: boolean;
  showFeedbackRequest?: boolean;
}) {
  const router = useRouter();
  const { pathname, items, secondaryItems, account } = useNavigation();
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  // 메뉴를 연 화면을 기억해서, 브라우저 뒤로가기로 화면이 바뀌어도 메뉴가 닫히게 한다.
  const [menuPathname, setMenuPathname] = useState<string | null>(null);
  // 값을 남겨 두면 앞으로 가기로 돌아왔을 때 메뉴가 다시 열린다.
  if (menuPathname !== null && menuPathname !== pathname) setMenuPathname(null);

  // 메뉴를 연 채로 창을 넓히면 PC 화면을 가리지 않도록 닫는다.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeMenu = () => {
      if (desktop.matches) setMenuPathname(null);
    };
    desktop.addEventListener('change', closeMenu);
    return () => desktop.removeEventListener('change', closeMenu);
  }, []);

  const getHeaderProps = () => {
    if (pathname === '/') return { header: 'home' as const };
    if (pathname === '/profile') {
      return { header: 'profile' as const, pageTitle: '프로필' };
    }
    return {
      header: 'page' as const,
      // 약관처럼 메뉴에 없는 화면은 본문에 제목이 있어 비워 둔다.
      pageTitle: [...items, ...secondaryItems].find((item) => item.current)
        ?.label,
      showDivider: showDivider && !NO_DIVIDER_PATHS.includes(pathname),
    };
  };

  return (
    <>
      <MobileNavbar
        className='sticky top-0 z-40 md:hidden'
        linkComponent={Link}
        items={items}
        secondaryItems={secondaryItems}
        open={menuPathname === pathname}
        onOpenChange={(open) => setMenuPathname(open ? pathname : null)}
        onBackClick={() => router.back()}
        {...getHeaderProps()}
        {...(account.accountState === 'signedIn'
          ? {
              ...account,
              profileHref: '/profile',
              onLogoutClick: () => setIsLogoutOpen(true),
            }
          : account)}
      />
      {showFeedbackRequest && pathname !== '/profile' && (
        <FeedbackRequest
          layout='mobile'
          className='sticky top-[3.5rem] z-30 md:hidden'
        />
      )}
      {children}
      <LogoutFlow open={isLogoutOpen} onOpenChange={setIsLogoutOpen} />
    </>
  );
}

'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Sidebar } from '@/components/bud/Navigation/Sidebar';
import { LogoutFlow } from '@/components/common/LogoutFlow';
import { ProfileFlow } from '@/components/common/ProfileFlow';
import { useNavigation } from '@/hooks/useNavigation';
import { MobileNavbarLayout } from './MobileNavbarLayout';

/**
 * PC는 왼쪽에 Sidebar를 두고, 본문은 Sidebar의 폭을 뺀 나머지를 채운다.
 * 768px 미만에서는 Sidebar 대신 위쪽에 MobileNavbar를 둔다.
 */
export function SidebarLayout({
  children,
  showDivider,
  showFeedbackRequest,
}: {
  children: ReactNode;
  /** 모바일 상단바의 구분선 */
  showDivider?: boolean;
  /** 모바일 상단바 아래의 피드백 요청 */
  showFeedbackRequest?: boolean;
}) {
  const { items, secondaryItems, account } = useNavigation();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);

  return (
    <MobileNavbarLayout
      showDivider={showDivider}
      showFeedbackRequest={showFeedbackRequest}
    >
      <div className='md:flex md:min-h-dvh'>
        <Sidebar
          className='sticky top-0 z-40 h-dvh self-start max-md:hidden'
          expandedWidth='15.125rem'
          linkComponent={Link}
          items={items}
          secondaryItems={secondaryItems}
          {...(account.accountState === 'signedIn'
            ? {
                ...account,
                onProfileClick: () => setIsProfileOpen(true),
                onLogoutClick: () => setIsLogoutOpen(true),
              }
            : account)}
        />
        <main className='min-w-0 flex-1'>{children}</main>
      </div>
      <ProfileFlow open={isProfileOpen} onOpenChange={setIsProfileOpen} />
      <LogoutFlow open={isLogoutOpen} onOpenChange={setIsLogoutOpen} />
    </MobileNavbarLayout>
  );
}

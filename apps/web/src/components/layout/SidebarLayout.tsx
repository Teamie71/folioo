'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Sidebar } from '@/components/bud/Navigation/Sidebar';
import { LogoutModal } from '@/components/common/LogoutModal';
import { useNavigation } from '@/hooks/useNavigation';
import { MobileNavbarLayout } from './MobileNavbarLayout';

/**
 * PC는 왼쪽에 Sidebar를 두고, 본문은 Sidebar의 폭을 뺀 나머지를 채운다.
 * 768px 미만에서는 Sidebar 대신 위쪽에 MobileNavbar를 둔다.
 */
export function SidebarLayout({
  children,
  showDivider,
}: {
  children: ReactNode;
  /** 모바일 상단바의 구분선 */
  showDivider?: boolean;
}) {
  const { items, secondaryItems, account } = useNavigation();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  return (
    <MobileNavbarLayout showDivider={showDivider}>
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
                // TODO: 프로필 모달을 이관하면 onProfileClick에서 연다.
                onLogoutClick: () => setIsLogoutModalOpen(true),
              }
            : account)}
        />
        <main className='min-w-0 flex-1'>{children}</main>
      </div>
      <LogoutModal
        open={isLogoutModalOpen}
        onOpenChange={setIsLogoutModalOpen}
      />
    </MobileNavbarLayout>
  );
}

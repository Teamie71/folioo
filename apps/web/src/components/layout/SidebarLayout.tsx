'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  CorrectionPortfolioIcon,
  ExperienceIcon,
  FeedbackIcon,
  JobSearchIcon,
} from '@/components/bud/Icons';
import { Sidebar } from '@/components/bud/Navigation/Sidebar';
import { LogoutModal } from '@/components/common/LogoutModal';
import { SocialBadge } from '@/components/common/SocialBadge';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';

const SERVICE_ITEMS = [
  { label: '직무 찾기', href: '/recommendation', leadingIcon: JobSearchIcon },
  { label: '경험 정리', href: '/experience', leadingIcon: ExperienceIcon },
  {
    label: '포트폴리오 첨삭',
    href: '/correction',
    leadingIcon: CorrectionPortfolioIcon,
  },
];

const SECONDARY_ITEMS = [
  { label: '피드백', href: '/feedback', leadingIcon: FeedbackIcon },
];

/** 왼쪽에 Sidebar를 두고, 본문은 Sidebar의 폭을 뺀 나머지를 채운다. */
export function SidebarLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status } = useAuth();
  const { data: profile, isPending: isProfilePending } = useProfile();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const withCurrent = (items: typeof SERVICE_ITEMS) =>
    items.map((item) => ({
      ...item,
      current: pathname === item.href || pathname.startsWith(`${item.href}/`),
    }));

  const getAccountProps = () => {
    if (status === 'signedOut') {
      return { accountState: status, loginHref: '/login' };
    }
    // 이름이 바뀌어 보이지 않도록 프로필을 받을 때까지 계정 영역을 숨긴다.
    if (status === 'restoring' || isProfilePending) {
      return { accountState: 'restoring' as const };
    }
    return {
      accountState: status,
      userName: profile?.name ?? '사용자',
      userEmail: profile?.socialAccount.email ?? undefined,
      socialIcon: profile && <SocialBadge type={profile.socialAccount.type} />,
      // TODO: 프로필 모달을 이관하면 onProfileClick에서 연다.
      onLogoutClick: () => setIsLogoutModalOpen(true),
    };
  };

  return (
    <div className='flex min-h-dvh'>
      <Sidebar
        className='sticky top-0 z-40 h-dvh self-start'
        expandedWidth='15.125rem'
        linkComponent={Link}
        items={withCurrent(SERVICE_ITEMS)}
        secondaryItems={withCurrent(SECONDARY_ITEMS)}
        {...getAccountProps()}
      />
      <main className='min-w-0 flex-1'>{children}</main>
      <LogoutModal
        open={isLogoutModalOpen}
        onOpenChange={setIsLogoutModalOpen}
      />
    </div>
  );
}

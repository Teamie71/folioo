'use client';

import { usePathname } from 'next/navigation';
import {
  CorrectionPortfolioIcon,
  ExperienceIcon,
  FeedbackIcon,
  JobSearchIcon,
} from '@/components/bud/Icons';
import { SocialBadge } from '@/components/common/SocialBadge';
import { useAuth } from './useAuth';
import { useProfile } from './useProfile';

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

/** PC의 Sidebar와 모바일의 MobileNavbar가 함께 쓰는 메뉴와 계정 정보 */
export function useNavigation() {
  const pathname = usePathname();
  const { status } = useAuth();
  const { data: profile, isPending: isProfilePending } = useProfile();

  const withCurrent = (items: typeof SERVICE_ITEMS) =>
    items.map((item) => ({
      ...item,
      current: pathname === item.href || pathname.startsWith(`${item.href}/`),
    }));

  const getAccount = () => {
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
    };
  };

  return {
    pathname,
    items: withCurrent(SERVICE_ITEMS),
    secondaryItems: withCurrent(SECONDARY_ITEMS),
    account: getAccount(),
  };
}

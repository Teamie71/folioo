'use client';

import { Navbar } from '@/components/bud/Navigation/Navbar';
import { useAuth } from '@/hooks/useAuth';

const COMMON_PROPS = {
  items: [
    { label: '직무 찾기', href: '/recommendation' },
    { label: '경험 정리', href: '/experience' },
    { label: '포트폴리오 첨삭', href: '/correction' },
  ],
  feedbackHref: '/feedback',
};

export function HomeNavbar() {
  const { status, signOut } = useAuth();

  if (status === 'signedIn') {
    return (
      <Navbar
        {...COMMON_PROPS}
        accountState='signedIn'
        accountMenuItems={[
          // TODO: 프로필 모달을 이관하면 여기서 연다.
          { value: 'profile', label: '프로필' },
          // TODO: 로그아웃 확인 모달을 만들면 모달을 거쳐 로그아웃한다.
          { value: 'logout', label: '로그아웃', onSelect: signOut },
        ]}
      />
    );
  }

  if (status === 'restoring') {
    return <Navbar {...COMMON_PROPS} accountState='restoring' />;
  }

  return (
    <Navbar {...COMMON_PROPS} accountState='signedOut' loginHref='/login' />
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Navbar } from '@/components/bud/Navigation/Navbar';
import { FeedbackRequest } from '@/components/common/FeedbackRequest';
import { LogoutFlow } from '@/components/common/LogoutFlow';
import { ProfileFlow } from '@/components/common/ProfileFlow';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { FooterLayout } from '@/components/layout/FooterLayout';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { MobileNavbarLayout } from '@/components/layout/MobileNavbarLayout';
import { useAuth } from '@/hooks/useAuth';
import { color, text } from '@bud-design/tokens';

const NAV_ITEMS = [
  { label: '직무 찾기', href: '/recommendation' },
  { label: '경험 정리', href: '/experience' },
  { label: '포트폴리오 첨삭', href: '/correction' },
];

// TODO: 본문은 랜딩을 이관할 때 채운다.
export default function HomePage() {
  const { status } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);

  const accountProps =
    status === 'signedIn'
      ? {
          accountState: status,
          accountMenuItems: [
            {
              value: 'profile',
              label: '프로필',
              onSelect: () => setIsProfileOpen(true),
            },
            {
              value: 'logout',
              label: '로그아웃',
              onSelect: () => setIsLogoutOpen(true),
            },
          ],
        }
      : status === 'signedOut'
        ? { accountState: status, loginHref: '/login' }
        : { accountState: status };

  return (
    <MobileNavbarLayout>
      <FooterLayout>
        <div className={`${color.bg.default} sticky top-0 z-40 max-md:hidden`}>
          <LayoutContainer>
            <ContentContainer>
              <Navbar
                linkComponent={Link}
                items={NAV_ITEMS}
                feedbackHref='/feedback'
                {...accountProps}
              />
            </ContentContainer>
          </LayoutContainer>
          <FeedbackRequest layout='desktop' />
        </div>
        <main>
          <LayoutContainer>
            <ContentContainer className='py-[2rem]'>
              <h1 className={text.header.h1}>랜딩페이지</h1>
            </ContentContainer>
          </LayoutContainer>
        </main>
        <ProfileFlow open={isProfileOpen} onOpenChange={setIsProfileOpen} />
        <LogoutFlow open={isLogoutOpen} onOpenChange={setIsLogoutOpen} />
      </FooterLayout>
    </MobileNavbarLayout>
  );
}

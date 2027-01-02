'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Navbar } from '@/components/bud/Navigation/Navbar';
import { LogoutModal } from '@/components/common/LogoutModal';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { FooterLayout } from '@/components/layout/FooterLayout';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { MobileNavbarLayout } from '@/components/layout/MobileNavbarLayout';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { color } from '@bud-design/tokens';
import { ProfileExample } from './ProfileExample';

const NAV_ITEMS = [
  { label: '직무 찾기', href: '/recommendation' },
  { label: '경험 정리', href: '/experience' },
  { label: '포트폴리오 첨삭', href: '/correction' },
];

// Temporary integration fixture, not a product screen or finalized Button API.
export default function HomePage() {
  const { status } = useAuth();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const accountProps =
    status === 'signedIn'
      ? {
          accountState: status,
          accountMenuItems: [
            // TODO: 프로필 모달을 이관하면 여기서 연다.
            { value: 'profile', label: '프로필' },
            {
              value: 'logout',
              label: '로그아웃',
              onSelect: () => setIsLogoutModalOpen(true),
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
        </div>
        <main>
          <LayoutContainer>
            <ContentContainer className='flex flex-col gap-8 py-8'>
              <header className='space-y-3'>
                <h1 className='text-3xl font-bold'>공용 컴포넌트 개발 환경</h1>
                <p>BUD 토큰 · vanilla-extract recipes · Tailwind 레이아웃</p>
              </header>
              <section
                aria-label='버튼 상태'
                className='flex flex-wrap items-center gap-4'
              >
                <Button>기본 버튼</Button>
                <Button variant='secondary'>보조 버튼</Button>
                <Button size='small'>작은 버튼</Button>
                <Button disabled>비활성 버튼</Button>
              </section>
              <section aria-label='레이아웃 조합' className='space-y-3'>
                <p>외부 className으로 너비와 배치를 조정합니다.</p>
                <Button className='flex w-full'>전체 너비 버튼</Button>
              </section>
              <section aria-label='프로필 데이터'>
                <ProfileExample />
              </section>
            </ContentContainer>
          </LayoutContainer>
        </main>
        <LogoutModal
          open={isLogoutModalOpen}
          onOpenChange={setIsLogoutModalOpen}
        />
      </FooterLayout>
    </MobileNavbarLayout>
  );
}

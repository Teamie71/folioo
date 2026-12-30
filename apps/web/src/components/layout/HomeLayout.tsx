import type { ReactNode } from 'react';
import { Navbar } from '@/components/bud/Navigation/Navbar';
import { color } from '@bud-design/tokens';
import { LayoutContainer } from './LayoutContainer';
import { ContentContainer } from './ContentContainer';

const NAV_ITEMS = [
  { label: '직무 찾기', href: '/recommendation' },
  { label: '경험 정리', href: '/experience' },
  { label: '포트폴리오 첨삭', href: '/correction' },
];

/** PC 홈 레이아웃. Navbar와 콘텐츠 영역에 같은 최대 폭과 좌우 여백을 적용한다. */
export function HomeLayout({ children }: { children: ReactNode }) {
  return (
    <div className='flex min-h-[100dvh] flex-col'>
      <div className={`${color.bg.default} sticky top-0 z-40`}>
        <LayoutContainer>
          <ContentContainer>
            {/* TODO(auth): 로그인 상태에 따라 계정 영역을 바꾼다. */}
            <Navbar
              items={NAV_ITEMS}
              feedbackHref='/feedback'
              accountState='signedOut'
              loginHref='/login'
            />
          </ContentContainer>
        </LayoutContainer>
      </div>
      <main className='flex-1'>
        <LayoutContainer>{children}</LayoutContainer>
      </main>
    </div>
  );
}

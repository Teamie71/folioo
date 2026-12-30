import type { ReactNode } from 'react';
import { color } from '@bud-design/tokens';
import { ContentContainer } from './ContentContainer';
import { HomeNavbar } from './HomeNavbar';
import { LayoutContainer } from './LayoutContainer';

/** PC 홈 레이아웃. Navbar와 콘텐츠 영역에 같은 최대 폭과 좌우 여백을 적용한다. */
export function HomeLayout({ children }: { children: ReactNode }) {
  return (
    <div className='flex min-h-[100dvh] flex-col'>
      <div className={`${color.bg.default} sticky top-0 z-40`}>
        <LayoutContainer>
          <ContentContainer>
            <HomeNavbar />
          </ContentContainer>
        </LayoutContainer>
      </div>
      <main className='flex-1'>
        <LayoutContainer>{children}</LayoutContainer>
      </main>
    </div>
  );
}

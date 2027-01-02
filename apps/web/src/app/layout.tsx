import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { MOBILE_VIEWPORT_SCRIPT } from '@/lib/mobileViewport';
import { AppProviders } from '@/providers/AppProviders';
import '@/styles/globals.css';

const pretendard = localFont({
  src: '../../public/fonts/pretendard/PretendardVariable.woff2',
  weight: '45 920',
  style: 'normal',
  display: 'fallback',
  variable: '--bud-typography-font-default',
  fallback: [
    '-apple-system',
    'BlinkMacSystemFont',
    'system-ui',
    'Apple SD Gothic Neo',
    'Noto Sans KR',
    'sans-serif',
  ],
});

export const metadata: Metadata = {
  title: 'Folioo — 스타일 개발 환경',
  description: 'BUD 토큰과 vanilla-extract 스타일 통합 확인',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // 모바일은 위쪽 MobileNavbar 높이(56px)를 알려야, 화면을 옮길 때 Next.js가 맨 위로 올린다.
    <html
      lang='ko'
      className={`${pretendard.variable} max-md:scroll-pt-[3.5rem]`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOBILE_VIEWPORT_SCRIPT }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { LAST_AUTH_SCRIPT } from '@/lib/authStore';
import { FEEDBACK_REQUEST_SCRIPT } from '@/lib/feedbackRequest';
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
  title: 'Folioo',
  description:
    '인사이트 기록부터 AI 컨설턴트와의 쉽고 체계적인 경험 정리, 지원 맞춤 포트폴리오 첨삭까지. Folioo와 함께 나의 경쟁력을 발굴하세요.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // 모바일은 위쪽 MobileNavbar 높이(56px)를 알려야, 화면을 옮길 때 Next.js가 맨 위로 올린다.
    // suppressHydrationWarning: head의 스크립트가 html에 속성을 먼저 붙여 서버와 달라진다.
    <html
      lang='ko'
      suppressHydrationWarning
      className={`${pretendard.variable} max-md:scroll-pt-[3.5rem]`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOBILE_VIEWPORT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: FEEDBACK_REQUEST_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LAST_AUTH_SCRIPT }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

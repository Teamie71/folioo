'use client';

import { color } from '@bud-design/tokens';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef } from 'react';
import { SocialLoginButton } from '@/components/bud/Button/SocialLoginButton';
import { MainLogoIcon } from '@/components/bud/Icons';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { useAuth } from '@/hooks/useAuth';
import { useGoBack } from '@/hooks/useGoBack';
import { getLoginRedirectUrl } from '@/lib/loginRedirect';
import { policyLink } from './LoginContent.css';

const POLICY_LINKS = [
  { label: '서비스 이용약관', href: '/tos' },
  { label: '개인정보 처리방침', href: '/privacy' },
  { label: '마케팅 정보 수신', href: '/marketing' },
];

/** 로그인하면 redirect_to의 화면으로, 없으면 이전 화면으로 보낸다. 이미 로그인한 채 들어와도 같다. */
function useLeaveWhenSignedIn() {
  const router = useRouter();
  const goBack = useGoBack();
  const { status } = useAuth();
  // 뒤로 가기가 두 번 실행되면 이전 화면을 지나친다.
  const hasLeft = useRef(false);

  useEffect(() => {
    if (status !== 'signedIn' || hasLeft.current) return;
    hasLeft.current = true;

    const redirectUrl = getLoginRedirectUrl(window.location);
    if (redirectUrl) router.replace(redirectUrl);
    else goBack();
  }, [status, router, goBack]);
}

export function LoginContent() {
  useLeaveWhenSignedIn();
  // TODO(auth): 누른 서비스의 로그인 주소로 이동하고, 신규 회원은 약관 동의(/terms)로 보낸다.
  const { status, signIn } = useAuth();

  return (
    // 시안처럼 가운데보다 조금 위에 둔다. 위아래 여백의 비율은 모바일 211:301, PC 300:474다.
    <main className='grid min-h-dvh grid-rows-[minmax(2rem,211fr)_auto_minmax(2rem,301fr)] md:grid-rows-[minmax(2rem,300fr)_auto_minmax(2rem,474fr)]'>
      <div className='row-start-2'>
        <LayoutContainer>
          <div className='flex flex-col items-center gap-[3.75rem]'>
            <h1 className='sr-only'>로그인</h1>
            <Link href='/' aria-label='Folioo 홈'>
              <MainLogoIcon
                color='primary'
                className='block h-[3.125rem] w-[12.5rem] md:h-[4.0625rem] md:w-[16.25rem]'
                aria-hidden
              />
            </Link>
            {/* 로그인 여부를 확인하는 동안과 다른 화면으로 옮겨지는 동안에는 자리만 비워 둔다. */}
            <div
              className={`flex w-full max-w-[19rem] flex-col gap-[1.25rem] ${status === 'signedOut' ? '' : 'invisible'}`}
            >
              <SocialLoginButton socialType='kakao' onClick={signIn} />
              <SocialLoginButton socialType='naver' onClick={signIn} />
            </div>
            {/* 폭 320px에서도 한 줄에 들어가도록 360px보다 좁으면 간격을 줄인다. */}
            <nav
              aria-label='약관'
              className='flex items-center gap-[min(0.75rem,3.4vw)] md:gap-[1.25rem]'
            >
              {POLICY_LINKS.map(({ label, href }, index) => (
                <Fragment key={href}>
                  {index > 0 && (
                    <span
                      aria-hidden
                      className={`h-[0.75rem] border-l md:h-[1.0625rem] ${color.border.divider}`}
                    />
                  )}
                  <Link
                    href={href}
                    className={`${policyLink} ${color.text.secondary}`}
                  >
                    {label}
                  </Link>
                </Fragment>
              ))}
            </nav>
          </div>
        </LayoutContainer>
      </div>
    </main>
  );
}

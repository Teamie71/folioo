'use client';

import { color, text } from '@bud-design/tokens';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { MainLogoIcon } from '@/components/bud/Icons';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { MobileNavbarLayout } from '@/components/layout/MobileNavbarLayout';
import { useAuth } from '@/hooks/useAuth';
import { useAgreeTerms } from '@/hooks/useProfile';
import { TermsAgreementFields } from './TermsAgreementFields';

// TODO(auth): 가입 직후에만 열 수 있게 하고, 아니면 이전 화면으로 돌려보낸다.
export function TermsContent() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { mutate: agreeTerms, isPending, isSuccess, isError } = useAgreeTerms();
  const [agreement, setAgreement] = useState({
    isServiceAgreed: false,
    isPrivacyAgreed: false,
    isMarketingAgreed: false,
  });
  const isRequiredAgreed =
    agreement.isServiceAgreed && agreement.isPrivacyAgreed;

  const handleSignUp = () =>
    agreeTerms(agreement, {
      onSuccess: () => {
        // TODO(auth): 실제 인증에서는 이 화면에 오기 전에 로그인되므로 삭제한다.
        signIn();
        // TODO(auth): 직무 찾기 결과나 카카오 연결을 하다가 가입했으면 그 화면으로 보낸다.
        router.replace('/');
      },
    });

  return (
    <MobileNavbarLayout showFeedbackRequest={false}>
      <main className='pt-[2.5rem] pb-[7.5rem] md:pt-[3.75rem]'>
        <LayoutContainer>
          <ContentContainer className='flex flex-col gap-[1.25rem] md:gap-[3.75rem]'>
            <MainLogoIcon
              color='primary'
              className='block h-[1.875rem] w-[7.5rem] md:h-[2.5rem] md:w-[10rem]'
              role='img'
              aria-label='Folioo'
            />
            <div className='flex flex-col gap-[1.75rem]'>
              <div
                className={`flex items-center justify-between md:border-b md:pb-[1.25rem] ${color.border.divider}`}
              >
                <h1
                  className={`md:text-(length:--bud-typography-header-h3-size)/(--bud-typography-header-h3-line-height) ${text.header.h4}`}
                >
                  약관 동의
                </h1>
                {/* 모바일은 화면 아래에 고정하고, PC는 제목 옆에 둔다. */}
                <div
                  className={`flex flex-col gap-[0.75rem] max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:px-[1rem] max-md:pt-[0.75rem] max-md:pb-[1.5rem] md:flex-row md:items-center md:gap-[1.25rem] ${color.bg.default}`}
                >
                  {isError && (
                    <p
                      role='alert'
                      className={`break-keep max-md:text-center ${text.body.body2.regular} ${color.text.error}`}
                    >
                      가입에 실패했어요. 잠시 후 다시 시도해 주세요.
                    </p>
                  )}
                  {/* 홈으로 옮겨질 때까지 다시 누르지 못하게 한다. */}
                  <div className='md:shrink-0'>
                    <ActionButton
                      size='l'
                      width='fill'
                      disabled={!isRequiredAgreed}
                      loading={isPending || isSuccess}
                      onClick={handleSignUp}
                    >
                      가입하기
                    </ActionButton>
                  </div>
                </div>
              </div>
              <TermsAgreementFields value={agreement} onChange={setAgreement} />
            </div>
          </ContentContainer>
        </LayoutContainer>
      </main>
    </MobileNavbarLayout>
  );
}

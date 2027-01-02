'use client';

import { color, text } from '@bud-design/tokens';
import Link from 'next/link';
import { useState } from 'react';
import { Skeleton } from '@/components/bud/Alert/Skeleton';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';
import { Card } from '@/components/bud/Card/Card';
import { ChevronLeftIcon, ErrorIcon } from '@/components/bud/Icons';
import { Checkbox } from '@/components/bud/Select/Checkbox';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { useGoBack } from '@/hooks/useGoBack';
import { useProfile } from '@/hooks/useProfile';
import { WithdrawFlow } from './WithdrawFlow';
import { WithdrawReasonFields } from './WithdrawReasonFields';

const NOTICES = [
  '지금 탈퇴하시면 생성한 커리어 기록과 남은 이용권이 모두 소멸돼요.',
  '소멸된 모든 기록은 재가입 시에도 복구되지 않아요.',
  '재가입 시에는 가입 선물이 제공되지 않아요.',
];

const H3_ON_PC =
  'md:text-(length:--bud-typography-header-h3-size)/(--bud-typography-header-h3-line-height)';
const HEADING = `break-keep wrap-anywhere ${H3_ON_PC} ${text.header.h5}`;

export function WithdrawContent() {
  const goBack = useGoBack();
  const { data: profile, isLoading } = useProfile();
  // 탈퇴하면 프로필이 비워지므로, 완료 안내가 떠 있는 동안 제목이 바뀌지 않게 이름을 남겨 둔다.
  const [name, setName] = useState('');
  if (profile && profile.name !== name) setName(profile.name);
  const [isAgreed, setIsAgreed] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [otherReason, setOtherReason] = useState('');
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  return (
    <LayoutContainer>
      <ContentContainer className='pt-[1.5rem] pb-[5rem] md:pt-[3.75rem] md:pb-[10rem]'>
        <div className='flex items-center gap-[1.25rem]'>
          {/* 모바일은 상단바의 뒤로가기를 쓴다. */}
          <IconButton
            className='max-md:hidden'
            size='hug'
            icon={<ChevronLeftIcon />}
            aria-label='뒤로가기'
            onClick={goBack}
          />
          <h1 className={`${H3_ON_PC} ${text.header.h4}`}>회원 탈퇴</h1>
        </div>

        <section className='mt-[2.5rem] md:mt-[4.5rem]'>
          <div className='md:px-[1.75rem]'>
            {isLoading ? (
              <div role='status' aria-label='프로필을 불러오는 중'>
                <Skeleton
                  shape='block'
                  height='1.95rem'
                  radius='md'
                  width='18.25rem'
                />
              </div>
            ) : (
              <h2 className={HEADING}>
                {name && `${name}님, `}정말 탈퇴하시겠어요?
              </h2>
            )}
          </div>
          <Card surface='outline' className='mt-[1.25rem]'>
            <ul className='flex flex-col gap-[1rem] px-[1rem] py-[1.25rem] md:gap-[1.25rem] md:p-[1.75rem]'>
              {NOTICES.map((notice) => (
                <li
                  key={notice}
                  className='flex items-start gap-[0.5rem] md:gap-[0.75rem]'
                >
                  <ErrorIcon
                    color='error'
                    className='size-[1.5rem] shrink-0 md:size-[1.75rem]'
                    aria-hidden
                  />
                  <p
                    className={`break-keep md:pt-[0.15rem] md:text-(length:--bud-typography-body-body1-semibold-size)/(--bud-typography-body-body1-semibold-line-height) ${text.body.body2.semibold}`}
                  >
                    {notice}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
          <div
            className={`mt-[1.25rem] flex flex-col items-start gap-[0.5rem] break-keep md:px-[1.75rem] ${text.body.body2.regular} ${color.text.secondary}`}
          >
            <p>
              개인정보 관련 자세한 규정은{' '}
              <Link href='/privacy' className='underline'>
                개인정보처리방침
              </Link>
              을 확인해주세요.
            </p>
            <Checkbox
              shape='circle'
              label={
                <span className={color.text.secondary}>
                  회원 탈퇴 유의사항을 확인하였으며, 이에 동의합니다.
                </span>
              }
              checked={isAgreed}
              onCheckedChange={setIsAgreed}
            />
          </div>
        </section>

        {isAgreed && (
          <section className='mt-[3.75rem] transition-opacity duration-400 ease-out md:mt-[5rem] md:pl-[1.75rem] starting:opacity-0'>
            <h2 className={HEADING}>
              {name && `${name}님께서 `}탈퇴하시려는 이유를 알려주세요.
            </h2>
            <p
              className={`mt-[0.75rem] mb-[1rem] break-keep ${text.body.body2.regular} ${color.text.secondary}`}
            >
              전해주신 의견을 참고하여 더 나은 Folioo를 만들게요.
            </p>
            <WithdrawReasonFields
              reason={reason}
              onReasonChange={setReason}
              otherReason={otherReason}
              onOtherReasonChange={setOtherReason}
            />
            <div className='mt-[2.5rem] md:w-fit'>
              <ActionButton
                size='l'
                width='fill'
                disabled={!reason}
                onClick={() => setIsConfirmOpen(true)}
              >
                탈퇴하기
              </ActionButton>
            </div>
          </section>
        )}
      </ContentContainer>
      <WithdrawFlow open={isConfirmOpen} onOpenChange={setIsConfirmOpen} />
    </LayoutContainer>
  );
}

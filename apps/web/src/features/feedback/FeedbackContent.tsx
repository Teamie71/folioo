'use client';

import { color, text } from '@bud-design/tokens';
import { ErrorState } from '@/components/bud/Alert/ErrorState';
import { Skeleton } from '@/components/bud/Alert/Skeleton';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { IconButton } from '@/components/bud/Button/IconButton';
import { ChevronLeftIcon } from '@/components/bud/Icons';
import { ContentContainer } from '@/components/layout/ContentContainer';
import { LayoutContainer } from '@/components/layout/LayoutContainer';
import { useFeedbackQuestions } from '@/hooks/useFeedback';
import { useGoBack } from '@/hooks/useGoBack';
import { FeedbackForm } from './FeedbackForm';

export function FeedbackContent() {
  const goBack = useGoBack();
  const {
    data: questions,
    isError,
    isFetching,
    refetch,
  } = useFeedbackQuestions();

  return (
    <>
      <header
        className={`py-[1.5rem] md:pt-[4.5rem] md:pb-[1.75rem] ${color.bg.secondary}`}
      >
        <LayoutContainer>
          <ContentContainer className='flex flex-col gap-[0.75rem] md:gap-[1.25rem]'>
            <div className='flex items-center gap-[1.25rem]'>
              {/* 모바일은 상단바의 뒤로가기를 쓴다. */}
              <IconButton
                className='max-md:hidden'
                size='hug'
                icon={<ChevronLeftIcon />}
                aria-label='뒤로가기'
                onClick={goBack}
              />
              <h1
                className={`md:text-(length:--bud-typography-header-h3-size)/(--bud-typography-header-h3-line-height) ${text.header.h4}`}
              >
                Folioo 사용 후기
              </h1>
            </div>
            <p
              className={`break-keep md:pl-[3rem] ${text.body.body2.semibold} ${color.text.primary}`}
            >
              베스트 피드백 선정 시 배민 1만원권을 드립니다!
            </p>
          </ContentContainer>
        </LayoutContainer>
      </header>

      <LayoutContainer>
        <ContentContainer className='pt-[2.5rem] pb-[5rem] md:pt-[4.5rem] md:pb-[6.25rem]'>
          {questions ? (
            <FeedbackForm questions={questions} />
          ) : isError ? (
            <ErrorState
              message={
                '질문을 불러오지 못했어요.\n아래 버튼을 눌러 다시 시도해 주세요.'
              }
              retrying={isFetching}
              actions={
                <ActionButton
                  size='s'
                  variant='brandOutline'
                  loading={isFetching}
                  onClick={() => refetch()}
                >
                  다시 시도하기
                </ActionButton>
              }
            />
          ) : (
            <div role='status' aria-label='질문을 불러오는 중'>
              <Skeleton textStyle='h5' width='19rem' />
              <div className='mt-[1.75rem] flex flex-col gap-[1.5rem] md:px-[1.25rem]'>
                {['9rem', '7rem', '11rem', '16rem', '18rem'].map((width) => (
                  <Skeleton key={width} textStyle='body2' width={width} />
                ))}
              </div>
            </div>
          )}
        </ContentContainer>
      </LayoutContainer>
    </>
  );
}

'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { ErrorState } from '@/components/bud/Alert/ErrorState';
import { Stepper } from '@/components/bud/Alert/Stepper';
import { ActionButton } from '@/components/bud/Button/ActionButton';

function ExampleCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className='flex min-w-0 flex-col gap-[0.5rem]'>
      <h4 className={text.body.body2.semibold}>{title}</h4>
      {children}
    </section>
  );
}

function useSimulatedRetry(durationMs = 1200) {
  const [retrying, setRetrying] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const trigger = () => {
    if (retrying) return;
    setRetrying(true);
    timerRef.current = setTimeout(() => {
      setRetrying(false);
      setAttempts((count) => count + 1);
      timerRef.current = null;
    }, durationMs);
  };

  return { retrying, attempts, trigger };
}

function SmallSectionFailure() {
  const pdfRetry = useSimulatedRetry();
  const analysisRetry = useSimulatedRetry();

  return (
    <div className='flex flex-col gap-[1.5rem]'>
      <div
        className={`flex w-full max-w-[66rem] flex-col gap-[0.5rem] border p-[1.5rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
      >
        <h5 className={`${text.header.h5} ${color.text.default}`}>
          PDF 포트폴리오 텍스트 정리
        </h5>
        <ErrorState
          align='start'
          actionAlign='center'
          message={
            '포트폴리오를 텍스트로 정리하는 중 오류가 발생했어요.\n아래 버튼을 눌러 다시 시도해주세요.'
          }
          retrying={pdfRetry.retrying}
          actions={
            <div className='flex w-full justify-center py-[3.5rem]'>
              <ActionButton
                size='s'
                variant='brandOutline'
                loading={pdfRetry.retrying}
                onClick={pdfRetry.trigger}
              >
                다시 시도하기
              </ActionButton>
            </div>
          }
        />
        <p
          aria-live='polite'
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {pdfRetry.retrying
            ? 'PDF 텍스트 추출을 다시 요청하는 중…'
            : pdfRetry.attempts > 0
              ? `재시도 실행 ${pdfRetry.attempts}회`
              : '섹션 제목과 좌측 오류 문구를 유지한 채 하단 영역 중앙에 다시 시도하기를 둡니다.'}
        </p>
      </div>

      <div
        className={`flex w-full max-w-[66rem] flex-col gap-[0.5rem] border p-[1.5rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
      >
        <h5
          className={`flex items-center gap-[0.25rem] ${text.header.h5} ${color.text.default}`}
        >
          <span>기업 분석 정보</span>
          <span aria-hidden='true' className={color.text.error}>
            *
          </span>
        </h5>
        <ErrorState
          align='start'
          actionAlign='center'
          message={
            '기업 분석 정보 생성 중 오류가 발생했어요.\n아래 버튼을 눌러 다시 시도해주세요.'
          }
          retrying={analysisRetry.retrying}
          actions={
            <div
              className={`flex min-h-[17.125rem] w-full items-center justify-center border ${radius['2xl']} ${color.bg.default} ${color.border.placeholder}`}
            >
              <ActionButton
                size='s'
                variant='brandOutline'
                loading={analysisRetry.retrying}
                onClick={analysisRetry.trigger}
              >
                다시 시도하기
              </ActionButton>
            </div>
          }
        />
        <p
          aria-live='polite'
          className={`${text.caption.caption1.regular} ${color.text.secondary}`}
        >
          {analysisRetry.retrying
            ? '기업 분석 정보를 다시 요청하는 중…'
            : analysisRetry.attempts > 0
              ? `재시도 실행 ${analysisRetry.attempts}회`
              : '작성 영역 테두리 박스를 유지하고 정중앙에 다시 시도하기를 배치합니다.'}
        </p>
      </div>
    </div>
  );
}

function CorrectionFailure() {
  const retry = useSimulatedRetry();

  return (
    <div
      className={`flex w-full max-w-[66rem] flex-col items-center gap-[4rem] border px-[2rem] py-[3rem] ${radius.md} ${color.bg.default} ${color.border.divider}`}
    >
      <div className='w-full'>
        <Stepper
          accessibleName='포트폴리오 첨삭 진행 단계'
          steps={['지원 정보', '포트폴리오 업로드', '기업 분석', '첨삭 결과']}
          currentStep={4}
        />
      </div>
      <ErrorState
        size='m'
        message={
          '앗, 포트폴리오 첨삭 중 오류가 발생했어요.\n아래 버튼을 눌러 다시 시도해주세요.'
        }
        retrying={retry.retrying}
        actions={
          <ActionButton
            size='s'
            variant='brandOutline'
            loading={retry.retrying}
            onClick={retry.trigger}
          >
            다시 시도하기
          </ActionButton>
        }
      />
      <p
        aria-live='polite'
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        {retry.retrying
          ? '첨삭 생성을 다시 요청하는 중…'
          : retry.attempts > 0
            ? `재시도 실행 ${retry.attempts}회`
            : '단계 표시 아래에서 첨삭 생성 실패(header/h5)와 다시 시도하기를 보여줍니다.'}
      </p>
    </div>
  );
}

function AgentConversationFailure() {
  const retry = useSimulatedRetry();

  return (
    <div
      className={`flex w-[25rem] max-w-full flex-col gap-[2rem] border p-[1.25rem] ${radius.md} ${color.bg.subtle} ${color.border.divider}`}
    >
      <div className='flex justify-end'>
        <div
          className={`max-w-[calc(100%-3.75rem)] rounded-[0.625rem] rounded-br-[0.125rem] px-[0.625rem] py-[0.25rem] ${color.bg.default} ${text.body.body2.regular} ${color.text.default}`}
        >
          인턴 때 맡았던 온보딩 개편 경험을 정리해 줘.
        </div>
      </div>

      <ErrorState
        appearance='chat'
        message={
          '앗, 작업 중 오류가 발생했어요.\n아래 버튼을 눌러 다시 시도해 주세요.'
        }
        retrying={retry.retrying}
        actions={
          <ActionButton
            size='s'
            variant='neutralOutline'
            loading={retry.retrying}
            onClick={retry.trigger}
          >
            다시 시도하기
          </ActionButton>
        }
        retryError={
          retry.attempts > 0
            ? '다시 시도하지 못했어요. 잠시 후 다시 시도해 주세요.'
            : undefined
        }
      />
    </div>
  );
}

function AgentLoadFailure() {
  const retry = useSimulatedRetry();

  return (
    <div
      className={`flex h-[15rem] w-[25rem] max-w-full flex-col items-center justify-center border p-[1.25rem] ${radius.md} ${color.bg.subtle} ${color.border.divider}`}
    >
      <ErrorState
        appearance='chat'
        align='center'
        message='정보를 불러오지 못했어요.'
        retrying={retry.retrying}
        actions={
          <ActionButton
            size='s'
            variant='neutralOutline'
            loading={retry.retrying}
            onClick={retry.trigger}
          >
            다시 시도하기
          </ActionButton>
        }
      />
    </div>
  );
}

function CommonErrorPageExamples() {
  const [lastAction, setLastAction] = useState<string | null>(null);

  const desktopDescription = (
    <>
      <p>잠시 후 다시 시도하거나, 메인 페이지로 이동해 주세요.</p>
      <p>
        문제가 계속될 경우{' '}
        <a href='mailto:teamie0701@gmail.com'>teamie0701@gmail.com</a> 으로
        문의해 주세요.
      </p>
    </>
  );

  const mobileDescription = (
    <>
      <p>잠시 후 다시 시도하거나, 메인 페이지로 이동해 주세요.</p>
      <p>문제가 계속될 경우</p>
      <p>
        <a href='mailto:teamie0701@gmail.com'>teamie0701@gmail.com</a> 으로
        문의해 주세요.
      </p>
    </>
  );

  return (
    <div className='flex flex-col gap-[1.5rem]'>
      <div className='flex flex-wrap items-start gap-[1.5rem]'>
        <div
          className={`w-full max-w-[44rem] overflow-hidden border ${radius.md} ${color.border.divider}`}
        >
          <ErrorState
            appearance='page'
            layout='desktop'
            message='앗, 페이지를 찾을 수 없어요.'
            description={desktopDescription}
            actions={
              <ActionButton
                size='l'
                variant='primary'
                onClick={() => setLastAction('PC · 메인 페이지로 이동')}
              >
                메인 페이지로 이동
              </ActionButton>
            }
          />
        </div>

        <div
          className={`w-[22.5rem] max-w-full overflow-hidden border ${radius.md} ${color.border.divider}`}
        >
          <ErrorState
            appearance='page'
            layout='mobile'
            message='앗, 페이지를 찾을 수 없어요.'
            description={mobileDescription}
            actions={
              <ActionButton
                size='l'
                variant='primary'
                onClick={() => setLastAction('모바일 · 메인 페이지로 이동')}
              >
                메인 페이지로 이동
              </ActionButton>
            }
          />
        </div>
      </div>

      <p
        aria-live='polite'
        className={`${text.caption.caption1.regular} ${color.text.secondary}`}
      >
        {lastAction
          ? `실행: ${lastAction}`
          : 'Page에서는 visual 생략 시 기본 심볼이 PC 150px · 모바일 80px로 표시돼요.'}
      </p>
    </div>
  );
}

export function ErrorStateExamples() {
  return (
    <div className='flex flex-col gap-[2rem]'>
      <ExampleCard title='PDF 추출 · 기업 분석 생성 실패 (section · size="s" · align="start" · actionAlign="center")'>
        <SmallSectionFailure />
      </ExampleCard>
      <ExampleCard title='첨삭 생성 실패 (section · size="m" · header/h5 · brandOutline)'>
        <CorrectionFailure />
      </ExampleCard>
      <ExampleCard title='에이전트 응답 실패 (chat · align="start" · body2/regular · spacing/xs · retryError)'>
        <AgentConversationFailure />
      </ExampleCard>
      <ExampleCard title='에이전트 채팅 · 리스트 조회 실패 (chat · align="center" · ErrorIcon 24px · body2/semibold · spacing/sm)'>
        <AgentLoadFailure />
      </ExampleCard>
      <ExampleCard title='공통 오류 · 페이지 없음 (page · desktop · mobile)'>
        <CommonErrorPageExamples />
      </ExampleCard>
    </div>
  );
}

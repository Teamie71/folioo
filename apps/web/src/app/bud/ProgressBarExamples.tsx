'use client';

import { useState } from 'react';
import { color, radius, text, vars } from '@bud-design/tokens';
import { ProgressBar } from '@/components/bud/Alert/ProgressBar';
import { ActionButton } from '@/components/bud/Button/ActionButton';
import { MainLogoIcon } from '@/components/bud/Icons';

type MobileRecMode = 'step1-empty' | 'step1-filled' | 'step2' | 'step3';

const INTEREST_TOTAL = 12;
const VALUES_TOTAL = 7;

export function ProgressBarExamples() {
  const [mobileMode, setMobileMode] = useState<MobileRecMode>('step2');
  const [interestDone, setInterestDone] = useState(6);
  const [valuesDone, setValuesDone] = useState(4);
  const [percent, setPercent] = useState(65);

  const interestItems = Array.from(
    { length: INTEREST_TOTAL },
    (_, i) => i < interestDone,
  );
  const valuesItems = Array.from(
    { length: VALUES_TOTAL },
    (_, i) => i < valuesDone,
  );

  return (
    <div className='flex flex-col gap-6'>
      {/* 1. 모바일 직무 찾기 (Determinate · Segmented + 문항 세분화) */}
      <div
        className={`flex flex-col gap-5 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            모바일 직무 찾기 (Determinate · Segmented · 문항 세분화)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            두께 `spacing.2xs`(4px), 구간 간격 `spacing.3xs`(2px), `radius.md`.
            2·3단계에서는 해당 구간 내부를 문항 단위로 세분화하고 하단에
            단계명·응답 수를 표시합니다.
          </p>
        </div>

        <div className='flex flex-wrap gap-2'>
          <ActionButton
            size='s'
            variant={
              mobileMode === 'step1-empty' ? 'primary' : 'neutralOutline'
            }
            onClick={() => setMobileMode('step1-empty')}
          >
            1단계 · 선택 전 (0)
          </ActionButton>
          <ActionButton
            size='s'
            variant={
              mobileMode === 'step1-filled' ? 'primary' : 'neutralOutline'
            }
            onClick={() => setMobileMode('step1-filled')}
          >
            1단계 · 선택 완료 (1)
          </ActionButton>
          <ActionButton
            size='s'
            variant={mobileMode === 'step2' ? 'primary' : 'neutralOutline'}
            onClick={() => setMobileMode('step2')}
          >
            2단계 · 흥미 세분화
          </ActionButton>
          <ActionButton
            size='s'
            variant={mobileMode === 'step3' ? 'primary' : 'neutralOutline'}
            onClick={() => setMobileMode('step3')}
          >
            3단계 · 가치관 (카운트 숨김)
          </ActionButton>
        </div>

        {(mobileMode === 'step2' || mobileMode === 'step3') && (
          <div className='flex flex-wrap items-center gap-2'>
            <ActionButton
              size='s'
              variant='neutralOutline'
              disabled={
                mobileMode === 'step2' ? interestDone <= 0 : valuesDone <= 0
              }
              onClick={() =>
                mobileMode === 'step2'
                  ? setInterestDone((n) => Math.max(0, n - 1))
                  : setValuesDone((n) => Math.max(0, n - 1))
              }
            >
              -1 응답
            </ActionButton>
            <ActionButton
              size='s'
              variant='neutralOutline'
              disabled={
                mobileMode === 'step2'
                  ? interestDone >= INTEREST_TOTAL
                  : valuesDone >= VALUES_TOTAL
              }
              onClick={() =>
                mobileMode === 'step2'
                  ? setInterestDone((n) => Math.min(INTEREST_TOTAL, n + 1))
                  : setValuesDone((n) => Math.min(VALUES_TOTAL, n + 1))
              }
            >
              +1 응답
            </ActionButton>
          </div>
        )}

        <div
          className={`max-w-[22.5rem] border p-4 ${radius.lg} ${color.border.divider} ${color.bg.default}`}
        >
          <ProgressBar
            accessibleName='직무 찾기 진행 단계'
            appearance='segmented'
            value={
              mobileMode === 'step1-empty'
                ? 0
                : mobileMode === 'step1-filled'
                  ? 1
                  : mobileMode === 'step2'
                    ? 2
                    : 3
            }
            max={3}
            activeSegment={
              mobileMode === 'step2'
                ? {
                    step: 2,
                    stepLabel: '흥미',
                    items: interestItems,
                    countText: `${interestDone}/${INTEREST_TOTAL} 응답`,
                  }
                : mobileMode === 'step3'
                  ? {
                      step: 3,
                      stepLabel: '가치관',
                      items: valuesItems,
                      countText: `${valuesDone}회 완료`,
                      hideCount: true,
                    }
                  : undefined
            }
          />
        </div>
      </div>

      {/* 2. 경험 맵 로딩 (Indeterminate · Continuous PC / 모바일) */}
      <div
        className={`flex flex-col gap-5 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            경험 맵 로딩 (Indeterminate · Continuous)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            PC는 `size=&quot;m&quot;`(8px) · 로고 아래 `spacing.2xl`(32px),
            모바일은 `size=&quot;s&quot;`(4px) · 로고 아래 `spacing.md`(16px)를
            사용합니다. 모션 줄이기 설정에서도 대기 표시를 유지합니다.
          </p>
        </div>

        <div className='grid gap-4 md:grid-cols-2'>
          <div
            className={`flex flex-col items-center justify-center border p-8 ${radius.lg} ${color.border.divider} ${color.bg.subtle}`}
            style={{ gap: vars.spacing['2xl'] }}
          >
            <MainLogoIcon
              color='primary'
              aria-hidden='true'
              focusable={false}
              className='h-[50px] w-[200px]'
            />
            <div className='w-full max-w-[18.3125rem]'>
              <ProgressBar
                accessibleName='맵 뷰를 불러오는 중'
                mode='indeterminate'
                size='m'
              />
            </div>
          </div>

          <div
            className={`flex flex-col items-center justify-center border p-8 ${radius.lg} ${color.border.divider} ${color.bg.subtle}`}
            style={{ gap: vars.spacing.md }}
          >
            <MainLogoIcon
              color='primary'
              aria-hidden='true'
              focusable={false}
              className='h-[25px] w-[100px]'
            />
            <div className='w-full max-w-[9.15625rem]'>
              <ProgressBar
                accessibleName='맵 뷰를 불러오는 중'
                mode='indeterminate'
                size='s'
              />
            </div>
          </div>
        </div>
      </div>

      {/* 3. 연속 진행률 + 라벨/수치 (Determinate · Continuous) */}
      <div
        className={`flex flex-col gap-5 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            Determinate · Continuous (라벨 · 수치 표시)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            `label`(`caption1/regular`)과 `valueLabel`(`caption1/semibold`)을
            트랙 위 `spacing.xs`(8px) 간격으로 표시합니다.
          </p>
        </div>

        <div className='flex flex-wrap gap-2'>
          {[0, 35, 65, 100].map((v) => (
            <ActionButton
              key={v}
              size='s'
              variant={percent === v ? 'primary' : 'neutralOutline'}
              onClick={() => setPercent(v)}
            >
              {v}%
            </ActionButton>
          ))}
        </div>

        <div className='max-w-[26rem]'>
          <ProgressBar
            accessibleName='포트폴리오 텍스트 추출 진행률'
            value={percent}
            max={100}
            label='포트폴리오 텍스트 추출 중'
            valueLabel={`${percent}%`}
          />
        </div>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { color, radius, text } from '@bud-design/tokens';
import { Stepper } from '@/components/bud/Alert/Stepper';
import { ActionButton } from '@/components/bud/Button/ActionButton';

const CORRECTION_STEPS = [
  '지원 정보',
  '포트폴리오 업로드',
  '기업 분석',
  '첨삭 결과',
] as const;

const RECOMMENDATION_STEPS = ['전공', '흥미', '가치관'] as const;

type RecommendationDemoMode =
  'major-empty' | 'major-done' | 'interest' | 'values' | 'waiting';

const INTEREST_TOTAL = 12;
const VALUES_TOTAL = 7;

export function StepperExamples() {
  const [correctionStep, setCorrectionStep] = useState(2);
  const [recMode, setRecMode] = useState<RecommendationDemoMode>('interest');
  const [interestDone, setInterestDone] = useState(6);
  const [valuesDone, setValuesDone] = useState(4);

  const interestItems = Array.from(
    { length: INTEREST_TOTAL },
    (_, i) => i < interestDone,
  );
  const valuesItems = Array.from(
    { length: VALUES_TOTAL },
    (_, i) => i < valuesDone,
  );

  const isInterest = recMode === 'interest';
  const isValues = recMode === 'values';

  return (
    <div className='flex flex-col gap-6'>
      {/* 1. 포트폴리오 첨삭 (4단계) */}
      <div
        className={`flex flex-col gap-5 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            포트폴리오 첨삭 (4단계 · 8px 트랙)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            트랙 두께 `spacing.xs`(8px), 완료·현재 단계 모두 `body2/bold` ·
            `text/selected`이며 현재 단계에만 `aria-current=&quot;step&quot;`이
            연결됩니다.
          </p>
        </div>

        <div className='flex flex-wrap gap-2'>
          {CORRECTION_STEPS.map((label, index) => {
            const stepNum = index + 1;
            return (
              <ActionButton
                key={label}
                size='s'
                variant={
                  correctionStep === stepNum ? 'primary' : 'neutralOutline'
                }
                onClick={() => setCorrectionStep(stepNum)}
              >
                {stepNum}. {label}
              </ActionButton>
            );
          })}
        </div>

        <Stepper
          accessibleName='포트폴리오 첨삭 진행 단계'
          steps={CORRECTION_STEPS}
          currentStep={correctionStep}
        />
      </div>

      {/* 2. PC 직무 찾기 (선택 전/후 채움 · 문항 세분화 · 대기 라벨 숨김) */}
      <div
        className={`flex flex-col gap-5 border p-6 ${radius.xl} ${color.border.divider} ${color.bg.default}`}
      >
        <div className='flex flex-col gap-1'>
          <span className={`${text.body.body2.semibold} ${color.text.default}`}>
            PC 직무 찾기 (단계 나누기 · 문항 세분화 · 라벨 숨김)
          </span>
          <p
            className={`${text.caption.caption1.regular} ${color.text.secondary}`}
          >
            1단계 선택 전/후 분리 채움(`filledSteps`), 2·3단계 문항 단위 세분화
            (`activeSegment`), 대기 화면의 라벨 숨김(`showLabels=false`)을
            지원합니다.
          </p>
        </div>

        <div className='flex flex-wrap gap-2'>
          <ActionButton
            size='s'
            variant={recMode === 'major-empty' ? 'primary' : 'neutralOutline'}
            onClick={() => setRecMode('major-empty')}
          >
            1단계 · 전공 미선택
          </ActionButton>
          <ActionButton
            size='s'
            variant={recMode === 'major-done' ? 'primary' : 'neutralOutline'}
            onClick={() => setRecMode('major-done')}
          >
            1단계 · 전공 선택
          </ActionButton>
          <ActionButton
            size='s'
            variant={isInterest ? 'primary' : 'neutralOutline'}
            onClick={() => setRecMode('interest')}
          >
            2단계 · 흥미 세분화
          </ActionButton>
          <ActionButton
            size='s'
            variant={isValues ? 'primary' : 'neutralOutline'}
            onClick={() => setRecMode('values')}
          >
            3단계 · 가치관 (카운트 숨김)
          </ActionButton>
          <ActionButton
            size='s'
            variant={recMode === 'waiting' ? 'primary' : 'neutralOutline'}
            onClick={() => setRecMode('waiting')}
          >
            대기 · 라벨 숨김
          </ActionButton>
        </div>

        {(isInterest || isValues) && (
          <div className='flex flex-wrap items-center gap-2'>
            <ActionButton
              size='s'
              variant='neutralOutline'
              disabled={isInterest ? interestDone <= 0 : valuesDone <= 0}
              onClick={() =>
                isInterest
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
                isInterest
                  ? interestDone >= INTEREST_TOTAL
                  : valuesDone >= VALUES_TOTAL
              }
              onClick={() =>
                isInterest
                  ? setInterestDone((n) => Math.min(INTEREST_TOTAL, n + 1))
                  : setValuesDone((n) => Math.min(VALUES_TOTAL, n + 1))
              }
            >
              +1 응답
            </ActionButton>
            <span
              className={`${text.caption.caption1.regular} ${color.text.secondary}`}
            >
              {isInterest
                ? `현재 ${interestDone}/${INTEREST_TOTAL} 응답`
                : `현재 ${valuesDone}회 완료 (화면 카운트 숨김 · aria-valuetext 유지)`}
            </span>
          </div>
        )}

        <Stepper
          accessibleName='직무 찾기 진행 단계'
          steps={RECOMMENDATION_STEPS}
          currentStep={
            recMode === 'major-empty' || recMode === 'major-done'
              ? 1
              : isInterest
                ? 2
                : 3
          }
          filledSteps={
            recMode === 'major-empty'
              ? 0
              : recMode === 'major-done'
                ? 1
                : undefined
          }
          showLabels={recMode !== 'waiting'}
          activeSegment={
            isInterest
              ? {
                  step: 2,
                  items: interestItems,
                  countText: `${interestDone}/${INTEREST_TOTAL} 응답`,
                }
              : isValues
                ? {
                    step: 3,
                    items: valuesItems,
                    countText: `${valuesDone}회 완료`,
                    hideCount: true,
                  }
                : undefined
          }
        />
      </div>
    </div>
  );
}

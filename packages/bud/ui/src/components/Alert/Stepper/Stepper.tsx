import type { HTMLAttributes, Ref } from 'react';
import { cx } from '../../../utils/cx';
import * as motion from '../ProgressBar/Interaction/ProgressMotion.css';
import { SubSegmentTrack, type ProgressSegmentDetail } from '../ProgressBar/SegmentTrack';
import * as styles from './Stepper.css';

export type StepperStepState = 'completed' | 'current' | 'upcoming';

export type StepperStepItem = {
  /** 단계 이름 (예: '지원 정보', '전공') */
  label: string;
  /** 단계 상태를 직접 덮어쓸 때 지정한다. 생략하면 `currentStep` 기준으로 계산한다. */
  state?: StepperStepState;
};

export type StepperStep = string | StepperStepItem;

type StepperOwnProps = {
  /** 순서가 있는 단계 목록 (문자열 배열 또는 `{ label, state }` 배열) */
  steps: readonly StepperStep[];
  /** 현재 단계 번호 (1-based) */
  currentStep: number;
  /**
   * 트랙에 채울 단계 수 (`0..steps.length`).
   * 생략하면 `currentStep`을 사용한다. 1단계 선택 전 `0` → 선택 후 `1`처럼 분리 제어할 수 있다.
   */
  filledSteps?: number;
  /** 상단 진행 트랙 표시 여부. @default true */
  showTrack?: boolean;
  /** 단계 번호와 라벨 행 표시 여부. PC 대기 화면처럼 트랙만 보일 때 `false`로 끈다. @default true */
  showLabels?: boolean;
  /** 특정 단계 구간 내부를 문항 단위로 세분화하고 라벨 옆에 응답 카운트를 표시한다. */
  activeSegment?: ProgressSegmentDetail;
  /** 트랙 및 단계 영역의 접근성 이름. @default '진행 단계' */
  accessibleName?: string;
  ref?: Ref<HTMLDivElement>;
};

type OwnKeys = keyof StepperOwnProps | 'children';

export type StepperProps = StepperOwnProps & Omit<HTMLAttributes<HTMLDivElement>, OwnKeys>;

function normalizeStep(step: StepperStep): StepperStepItem {
  return typeof step === 'string' ? { label: step } : step;
}

function resolveStepState(
  stepNum: number,
  currentStep: number,
  override?: StepperStepState,
): StepperStepState {
  if (override) return override;
  if (stepNum < currentStep) return 'completed';
  if (stepNum === currentStep) return 'current';
  return 'upcoming';
}

export function Stepper({
  steps,
  currentStep,
  filledSteps,
  showTrack = true,
  showLabels = true,
  activeSegment,
  accessibleName = '진행 단계',
  className,
  ref,
  ...rest
}: StepperProps) {
  const normalized = steps.map(normalizeStep);
  const totalSteps = Math.max(1, normalized.length);
  const clampedCurrent = Math.min(Math.max(0, Math.floor(currentStep)), totalSteps);
  const resolvedFilled = filledSteps ?? clampedCurrent;
  const clampedFilled = Math.min(Math.max(0, resolvedFilled), totalSteps);
  const activeSegStep =
    activeSegment && activeSegment.step >= 1 && activeSegment.step <= totalSteps
      ? activeSegment.step
      : null;

  const activeStepLabel = clampedCurrent >= 1 ? normalized[clampedCurrent - 1]?.label : undefined;
  const valueText =
    activeSegment && activeSegStep !== null
      ? [
          `${totalSteps}단계 중 ${activeSegStep}단계`,
          [normalized[activeSegStep - 1]?.label, activeSegment.countText].filter(Boolean).join(' '),
        ]
          .filter(Boolean)
          .join(', ')
      : activeStepLabel
        ? `${totalSteps}단계 중 ${clampedCurrent}단계, ${activeStepLabel}`
        : undefined;

  return (
    <div {...rest} ref={ref} className={cx(styles.root, className)}>
      {showTrack && (
        <div
          role="progressbar"
          aria-label={accessibleName}
          aria-valuemin={0}
          aria-valuemax={totalSteps}
          aria-valuenow={clampedCurrent}
          aria-valuetext={valueText}
          className={styles.track}
        >
          {activeSegment && activeSegStep !== null ? (
            normalized.map((step, index) => {
              const stepNum = index + 1;
              return (
                <div key={`${stepNum}-${step.label}`} className={styles.trackSlot}>
                  {stepNum === activeSegStep ? (
                    <SubSegmentTrack
                      items={activeSegment.items}
                      hasOpenEnd={activeSegment.hasOpenEnd}
                    />
                  ) : stepNum < activeSegStep ? (
                    <div className={styles.trackSlotFilled} />
                  ) : null}
                </div>
              );
            })
          ) : (
            <div
              className={cx(styles.continuousFill, motion.fillTransition)}
              style={{ transform: `scaleX(${clampedFilled / totalSteps})` }}
            />
          )}
        </div>
      )}

      {showLabels && (
        <ol
          aria-label={accessibleName}
          className={styles.list}
          style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}
        >
          {normalized.map((step, index) => {
            const stepNum = index + 1;
            const state = resolveStepState(stepNum, clampedCurrent, step.state);
            const visualState = state === 'upcoming' ? 'upcoming' : 'active';
            const showCount =
              activeSegment !== undefined &&
              stepNum === activeSegStep &&
              Boolean(activeSegment.countText) &&
              !activeSegment.hideCount;

            return (
              <li
                key={`${stepNum}-${step.label}`}
                aria-current={state === 'current' ? 'step' : undefined}
                data-step-state={state}
                className={styles.stepItem}
              >
                <span aria-hidden="true" className={styles.indicator[visualState]}>
                  {stepNum}
                </span>
                <span className={styles.labelGroup}>
                  <span className={styles.label[visualState]}>{step.label}</span>
                  {showCount && activeSegment?.countText && (
                    <span className={styles.countText}>{activeSegment.countText}</span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

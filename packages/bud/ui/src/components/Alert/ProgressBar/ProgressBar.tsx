import type { HTMLAttributes, ReactNode, Ref } from 'react';
import { cx } from '../../../utils/cx';
import * as motion from './Interaction/ProgressMotion.css';
import * as styles from './ProgressBar.css';
import { SubSegmentTrack, type ProgressSegmentDetail } from './SegmentTrack';

export type ProgressBarMode = 'determinate' | 'indeterminate';
export type ProgressBarAppearance = 'continuous' | 'segmented';
export type ProgressBarSize = 'm' | 's';

export type ProgressBarActiveSegment = ProgressSegmentDetail & {
  /** 모바일 Segmented 트랙 하단 해당 단계 칼럼에 표시할 단계명 (예: '흥미', '가치관') */
  stepLabel?: string;
};

type ProgressBarOwnProps = {
  /** 보조 기술에 전달할 진행 대상 이름 (예: '직무 찾기 진행 단계', '맵 뷰를 불러오는 중') */
  accessibleName: string;
  /** 트랙 위에 표시할 진행 설명 라벨 */
  label?: ReactNode;
  /** 트랙 위 우측에 표시할 진행 수치 라벨 */
  valueLabel?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

type ProgressBarVariantProps =
  | {
      /** 확정 진행률 · 연속 막대 (기본값) */
      mode?: 'determinate';
      appearance?: 'continuous';
      /** 현재 진행 값 (`0..max`) */
      value: number;
      /** 전체 기준 값. @default 100 */
      max?: number;
      /** 트랙 두께. `m`(spacing.xs · 8px, PC) · `s`(spacing.2xs · 4px, 모바일). @default 'm' */
      size?: ProgressBarSize;
      activeSegment?: never;
    }
  | {
      /** 확정 진행률 · 구간 분할 막대 (모바일 직무 찾기 등) */
      mode?: 'determinate';
      appearance: 'segmented';
      /** 채워진 단계 수 (`0..max`). 1단계 선택 전 `0`, 선택 후 `1`처럼 제어할 수 있다. */
      value: number;
      /** 전체 구간 개수 */
      max: number;
      /** 특정 단계 구간 내부를 문항 단위로 세분화한다. */
      activeSegment?: ProgressBarActiveSegment;
      size?: never;
    }
  | {
      /** 진행률을 알 수 없는 대기 막대 (경험 맵 로딩 등) */
      mode: 'indeterminate';
      appearance?: 'continuous';
      /** 트랙 두께. `m`(spacing.xs · 8px, PC) · `s`(spacing.2xs · 4px, 모바일). @default 'm' */
      size?: ProgressBarSize;
      value?: never;
      max?: never;
      activeSegment?: never;
    };

type OwnKeys =
  | keyof ProgressBarOwnProps
  | 'mode'
  | 'appearance'
  | 'size'
  | 'value'
  | 'max'
  | 'activeSegment'
  | 'children'
  | 'role'
  | 'aria-label'
  | 'aria-valuemin'
  | 'aria-valuemax'
  | 'aria-valuenow'
  | 'aria-busy';

export type ProgressBarProps = ProgressBarOwnProps &
  ProgressBarVariantProps &
  Omit<HTMLAttributes<HTMLDivElement>, OwnKeys>;

export function ProgressBar(props: ProgressBarProps) {
  const {
    accessibleName,
    label,
    valueLabel,
    mode = 'determinate',
    appearance = 'continuous',
    size: sizeProp,
    value: valueProp,
    max: maxProp,
    activeSegment,
    className,
    ref,
    'aria-valuetext': ariaValueTextProp,
    ...rest
  } = props;

  const isIndeterminate = mode === 'indeterminate';
  const isSegmented = !isIndeterminate && appearance === 'segmented';
  const size: ProgressBarSize = sizeProp ?? 'm';
  const showHeader = label !== undefined || valueLabel !== undefined;

  if (isIndeterminate) {
    return (
      <div {...rest} ref={ref} className={cx(styles.root, className)}>
        {showHeader && (
          <div className={styles.header}>
            {label !== undefined && <span className={styles.label}>{label}</span>}
            {valueLabel !== undefined && <span className={styles.valueLabel}>{valueLabel}</span>}
          </div>
        )}
        <div
          role="progressbar"
          aria-label={accessibleName}
          aria-busy="true"
          aria-valuetext={ariaValueTextProp}
          className={cx(styles.continuousTrack, styles.continuousSize[size])}
        >
          <div className={cx(styles.indeterminateFill, motion.indeterminate)} />
        </div>
      </div>
    );
  }

  if (isSegmented) {
    const totalSegments = Math.max(1, Math.floor(maxProp ?? 1));
    const filledCount = Math.min(Math.max(0, Math.floor(valueProp ?? 0)), totalSegments);
    const activeStep =
      activeSegment && activeSegment.step >= 1 && activeSegment.step <= totalSegments
        ? activeSegment.step
        : null;
    const ariaNow = activeStep ?? filledCount;
    const computedValueText =
      ariaValueTextProp ??
      (activeSegment && activeStep !== null
        ? [
            `${totalSegments}단계 중 ${activeStep}단계`,
            [activeSegment.stepLabel, activeSegment.countText].filter(Boolean).join(' '),
          ]
            .filter(Boolean)
            .join(', ')
        : undefined);
    const showSegmentCaption =
      activeSegment !== undefined &&
      activeStep !== null &&
      (Boolean(activeSegment.stepLabel) ||
        (Boolean(activeSegment.countText) && !activeSegment.hideCount));

    return (
      <div {...rest} ref={ref} className={cx(styles.root, className)}>
        {showHeader && (
          <div className={styles.header}>
            {label !== undefined && <span className={styles.label}>{label}</span>}
            {valueLabel !== undefined && <span className={styles.valueLabel}>{valueLabel}</span>}
          </div>
        )}
        <div
          role="progressbar"
          aria-label={accessibleName}
          aria-valuemin={0}
          aria-valuemax={totalSegments}
          aria-valuenow={ariaNow}
          aria-valuetext={computedValueText}
          className={styles.segmentedTrack}
        >
          {Array.from({ length: totalSegments }, (_, index) => {
            const stepNum = index + 1;
            const isFilled = activeStep !== null ? stepNum < activeStep : stepNum <= filledCount;

            if (activeSegment && stepNum === activeStep) {
              return (
                <div key={stepNum} className={styles.outerSegment}>
                  <SubSegmentTrack
                    items={activeSegment.items}
                    hasOpenEnd={activeSegment.hasOpenEnd}
                  />
                </div>
              );
            }

            return (
              <div key={stepNum} className={styles.outerSegment}>
                <div
                  className={cx(styles.fill, motion.fillTransition)}
                  style={{ transform: `scaleX(${isFilled ? 1 : 0})` }}
                />
              </div>
            );
          })}
        </div>
        {showSegmentCaption && activeSegment && activeStep !== null && (
          <div
            className={styles.segmentCaptionGrid}
            style={{ gridTemplateColumns: `repeat(${totalSegments}, minmax(0, 1fr))` }}
          >
            <div className={styles.segmentCaptionItem} style={{ gridColumnStart: activeStep }}>
              {activeSegment.stepLabel && (
                <span className={styles.segmentStepLabel}>{activeSegment.stepLabel}</span>
              )}
              {activeSegment.countText && !activeSegment.hideCount && (
                <span className={styles.segmentCountText}>{activeSegment.countText}</span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  const safeMax = maxProp !== undefined && maxProp > 0 ? maxProp : 100;
  const clampedValue = Math.min(Math.max(0, valueProp ?? 0), safeMax);
  const ratio = clampedValue / safeMax;

  return (
    <div {...rest} ref={ref} className={cx(styles.root, className)}>
      {showHeader && (
        <div className={styles.header}>
          {label !== undefined && <span className={styles.label}>{label}</span>}
          {valueLabel !== undefined && <span className={styles.valueLabel}>{valueLabel}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={accessibleName}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={clampedValue}
        aria-valuetext={ariaValueTextProp}
        className={cx(styles.continuousTrack, styles.continuousSize[size])}
      >
        <div
          className={cx(styles.continuousFill, motion.fillTransition)}
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
    </div>
  );
}

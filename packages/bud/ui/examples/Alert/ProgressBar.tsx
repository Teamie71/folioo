/**
 * ProgressBar (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - accessibleName : string                                   (필수 · aria-label)
 * - mode           : 'determinate' | 'indeterminate'          (기본 'determinate')
 * - appearance     : 'continuous' | 'segmented'               (기본 'continuous')
 * - size           : 'm' (8px) | 's' (4px)                    (continuous 전용, 기본 'm')
 * - value / max    : number                                   (determinate 필수)
 * - activeSegment  : { step, items, countText?, hideCount?, hasOpenEnd?, stepLabel? } (segmented 전용)
 * - label          : ReactNode                                (선택 · 트랙 위 라벨)
 * - valueLabel     : ReactNode                                (선택 · 트랙 위 수치)
 *
 * @example 조합
 * ```tsx
 * // 모바일 직무 찾기 (Segmented · 3단계)
 * <ProgressBar
 *   accessibleName="직무 찾기 진행 단계"
 *   appearance="segmented"
 *   value={1}
 *   max={3}
 * />
 *
 * // 모바일 직무 찾기 2단계 문항 세분화 (Segmented · activeSegment)
 * <ProgressBar
 *   accessibleName="직무 찾기 진행 단계"
 *   appearance="segmented"
 *   value={2}
 *   max={3}
 *   activeSegment={{
 *     step: 2,
 *     stepLabel: '흥미',
 *     items: [true, true, true, false, false, false],
 *     countText: '3/6 응답',
 *   }}
 * />
 *
 * // 경험 맵 로딩 (Indeterminate · PC 8px / 모바일 size="s" 4px)
 * <ProgressBar accessibleName="맵 뷰를 불러오는 중" mode="indeterminate" />
 * <ProgressBar accessibleName="맵 뷰를 불러오는 중" mode="indeterminate" size="s" />
 * ```
 */
export { ProgressBar } from '@bud-design/ui';
export type {
  ProgressBarActiveSegment,
  ProgressBarAppearance,
  ProgressBarMode,
  ProgressBarProps,
  ProgressBarSize,
  ProgressSegmentDetail,
} from '@bud-design/ui';

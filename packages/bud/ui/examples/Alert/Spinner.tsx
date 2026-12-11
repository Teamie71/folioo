/**
 * Spinner (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - size        : 'inline' (12) | 'button' (20) | 'page' (60)   (기본 'button')
 * - tone        : 'brand' | 'inverse'                           (기본 'brand')
 * - label       : ReactNode                                     (size="page" 전용)
 * - aria-label  : string                                        (단독 표시 · 문구 없음)
 * - aria-hidden : true                                          (장식 · 부모가 상태 안내)
 *   ※ label / aria-label / aria-hidden 중 하나 필수
 *
 * @example 조합
 * ```tsx
 * // Inline (12)
 * <Spinner size="inline" tone="brand" aria-hidden />
 * <Spinner size="inline" tone="inverse" aria-hidden />
 *
 * // Button (20)
 * <Spinner size="button" tone="brand" aria-label="추출 중" />
 * <Spinner size="button" tone="inverse" aria-hidden />
 *
 * // Page (60)
 * <Spinner size="page" tone="brand" aria-label="불러오는 중" />
 * <Spinner size="page" tone="brand" label="맞춤 직무를 분석 중이에요." />
 * <Spinner size="page" tone="inverse" label="맞춤 직무를 분석 중이에요." />
 * ```
 */
export { Spinner } from '@bud-design/ui';
export type { SpinnerProps, SpinnerSize, SpinnerTone } from '@bud-design/ui';

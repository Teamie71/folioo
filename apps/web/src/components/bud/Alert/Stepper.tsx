/**
 * Stepper (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - steps          : readonly (string | { label, state? })[]  (필수 · 순서 있는 단계 목록)
 * - currentStep    : number                                   (필수 · 1-based 현재 단계)
 * - filledSteps    : number                                   (선택 · 트랙 채움 단계 수, 기본 currentStep)
 * - showTrack      : boolean                                  (기본 true · 8px 트랙 표시)
 * - showLabels     : boolean                                  (기본 true · 번호·단계명 행 표시)
 * - activeSegment  : { step, items, countText?, hideCount?, hasOpenEnd? } (문항 단위 세분화)
 * - accessibleName : string                                   (기본 '진행 단계')
 *
 * @example 조합
 * ```tsx
 * // 포트폴리오 첨삭 (4단계)
 * <Stepper
 *   accessibleName="포트폴리오 첨삭 진행 단계"
 *   steps={['지원 정보', '포트폴리오 업로드', '기업 분석', '첨삭 결과']}
 *   currentStep={2}
 * />
 *
 * // PC 직무 찾기 1단계 (전공 선택 전 트랙 분리 채움)
 * <Stepper
 *   accessibleName="직무 찾기 진행 단계"
 *   steps={['전공', '흥미', '가치관']}
 *   currentStep={1}
 *   filledSteps={hasMajor ? 1 : 0}
 * />
 *
 * // PC 직무 찾기 2단계 (문항 세분화 + 응답 카운트)
 * <Stepper
 *   accessibleName="직무 찾기 진행 단계"
 *   steps={['전공', '흥미', '가치관']}
 *   currentStep={2}
 *   activeSegment={{
 *     step: 2,
 *     items: [true, true, true, false, false, false],
 *     countText: '3/6 응답',
 *   }}
 * />
 *
 * // PC 직무 찾기 대기 화면 (트랙만 표시)
 * <Stepper steps={['전공', '흥미', '가치관']} currentStep={3} showLabels={false} />
 * ```
 */
export { Stepper } from '@bud-design/ui';
export type {
  ProgressSegmentDetail,
  StepperProps,
  StepperStep,
  StepperStepItem,
  StepperStepState,
} from '@bud-design/ui';

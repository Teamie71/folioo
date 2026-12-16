/**
 * StatusIndicator (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 특정 행에 관한 상태를 작게 표시한다. 보여 줄 상태가 없으면 렌더링하지 않는다.
 * PDF 활동 · 카테고리 탭의 오류 점은 Tabs의 status가 그리므로 여기서 쓰지 않는다.
 *
 * Props:
 * - status    : 'working' | 'success' | 'error'   (필수)
 *     working은 Spinner Inline(12), success · error는 14px 상자 가운데의 6px 점이다.
 *     점은 2.4초마다 숨 쉬듯 옅어졌다 돌아오고(불투명도 100 ↔ 30%), 모션 줄이기 설정에서는 멈춘 점(60%)만 보인다.
 * - label     : string                            (필수. 숨겨도 스크린 리더에는 전달된다)
 * - showLabel : boolean                           (기본 false)
 *
 * 행 제목과의 간격은 부모 행에서 10px로 둔다.
 *
 * @example 에이전트 활동 행
 * ```tsx
 * <button type="button" className="flex items-center gap-[0.625rem]">
 *   새로운 활동 1
 *   <StatusIndicator status="working" label="작업 진행 중" />
 * </button>
 *
 * <StatusIndicator status="success" label="성공 응답 수신" />
 * <StatusIndicator status="error" label="실패 응답 수신" />
 * ```
 *
 * @example 상태 문구 함께 표시
 * ```tsx
 * <StatusIndicator status="working" label="작업 진행 중" showLabel />
 * <StatusIndicator status="success" label="성공 응답 수신" showLabel />
 * <StatusIndicator status="error" label="실패 응답 수신" showLabel />
 * ```
 */
export { StatusIndicator } from '@bud-design/ui';
export type {
  StatusIndicatorProps,
  StatusIndicatorStatus,
} from '@bud-design/ui';

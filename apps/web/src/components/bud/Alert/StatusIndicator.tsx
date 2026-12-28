/**
 * StatusIndicator (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 특정 행의 상태나 진행 중인 응답 대기를 표시한다. 보여 줄 상태가 없으면 렌더링하지 않는다.
 * PDF 활동 · 카테고리 탭의 오류 점은 Tabs의 status가 그리므로 여기서 쓰지 않는다.
 *
 * Props:
 * - status      : 'working' | 'active' | 'success' | 'error'   (필수)
 *     working은 Spinner Inline(12), success · error는 14px 상자 가운데의 6px 점(불투명도 100 ↔ 30%, 2.4초)이다.
 *     active는 20px 상자 가운데의 12px 브랜드 그라데이션 점(크기 12 ↔ 4px, 2.8초 반복)이며 모션 줄이기 설정에서는 12px로 멈춘다.
 * - label       : string                                       (필수. 숨겨도 스크린 리더에는 전달된다)
 * - showLabel   : boolean                                      (기본 false)
 * - description : ReactNode                                    (선택. showLabel이 true일 때 주 문구 아래 보조 안내 표시)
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
 * @example 에이전트 응답 대기 (active + description)
 * ```tsx
 * <StatusIndicator
 *   status="active"
 *   label="경험 내용을 정리하고 있어요..."
 *   showLabel
 *   description="AI 에이전트의 작업이 끝날 때까지 이 활동의 편집이 잠시 제한돼요."
 * />
 * ```
 */
export { StatusIndicator } from '@bud-design/ui';
export type {
  StatusIndicatorProps,
  StatusIndicatorStatus,
} from '@bud-design/ui';

/**
 * TextButton (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - size         : 's' | 'm'                    (기본 'm')
 * - color        : 'primary' | 'secondary'      (기본 'primary')
 * - underline    : boolean                      (기본 false, 켜면 기본 상태부터 밑줄)
 * - icon         : ReactNode                    (S 12 · M 16 에셋)
 * - iconPosition : 'leading' | 'trailing'       (기본 'leading')
 * - preset       : 'revert'                     (지정 시 size·color·underline 대신)
 * - href         : string                       (지정 시 <a>)
 * - linkComponent : 'a' | 라우터 링크            (기본 'a', href와 함께 사용. 예: next/link)
 * - disabled     : boolean                      (기본 false)
 * - loading      : boolean                      (기본 false, 요청 중 · 포커스 유지)
 *
 * Hover: Primary는 밑줄을 표시하고, Secondary는 color/text/default로 진해진다.
 * Disabled·Loading은 라벨·아이콘이 color/text/unactive가 되고 Hover·눌림이 없다.
 *
 * @example 조합
 * ```tsx
 * // PC 배너 피드백 남기기 (M · Primary · Trailing)
 * <TextButton href="/feedback" icon={<ChevronRightIcon />} iconPosition="trailing">피드백 남기기</TextButton>
 *
 * // 카카오 이동 모달 나중에 하기 (S · Secondary · Underline)
 * <TextButton size="s" color="secondary" underline onClick={close}>나중에 하기</TextButton>
 *
 * // 경험 정리 에이전트 채팅 이전으로 되돌리기
 * <TextButton preset="revert" icon={<ReplayIcon />} loading={pending} onClick={revert}>이전으로 되돌리기</TextButton>
 * ```
 * 되돌린 뒤의 "작업 내용을 이전으로 되돌렸어요." 완료 문구는 누를 수 없으므로 사용 화면이 버튼 대신 표시한다.
 * 완료 문구는 미리 두는 `role="status"` 영역 안에 넣어 스크린 리더가 읽게 하고,
 * 버튼에 있던 포커스는 완료 문구(`tabIndex={-1}`)로 옮긴다.
 * ```tsx
 * <div role="status">
 *   {reverted && <p ref={noticeRef} tabIndex={-1}><CheckIcon aria-hidden />작업 내용을 이전으로 되돌렸어요.</p>}
 * </div>
 * ```
 */
export { TextButton } from '@bud-design/ui';
export type {
  TextButtonAsButtonProps,
  TextButtonAsLinkProps,
  TextButtonColor,
  TextButtonIconPosition,
  TextButtonPreset,
  TextButtonProps,
  TextButtonSize,
} from '@bud-design/ui';

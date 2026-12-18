/**
 * BottomSheet (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props (공통):
 * - open            : boolean                     (필수)
 * - onOpenChange    : (open: boolean) => void     (필수)
 * - showCloseButton : boolean                     (기본: reward true / agent false)
 *
 * variant="reward":
 * - title           : string                      (필수)
 * - message         : string                      (필수)
 * - validityMessage : string
 * - label           : string                      (기본 '확인')
 * - onAction        : () => void
 *
 * variant="agent":
 * - height          : 'initial' | 'expanded'
 * - onHeightChange  : (height: BottomSheetHeight) => void
 * - content         : 'preparing' | 'chat'        (기본 'preparing')
 *   - preparing     : feedbackHref?: string
 *   - chat          : messages와 composer가 필수다. composer에 화면에서 구성한 입력 영역을 전달한다.
 *
 * @example 조합
 * ```tsx
 * // Reward
 * <BottomSheet open={open} onOpenChange={setOpen} variant="reward" title="리워드 지급" message="이용권이 지급되었어요." validityMessage="유효기간 30일" onAction={onConfirm} />
 *
 * // Agent (준비 중)
 * <BottomSheet open={open} onOpenChange={setOpen} variant="agent" feedbackHref="/feedback" />
 *
 * // Agent (채팅)
 * <BottomSheet
 *   open={open}
 *   onOpenChange={setOpen}
 *   variant="agent"
 *   content="chat"
 *   messages={messages}
 *   composer={<TextField appearance="agent" layout="sheet" onSend={handleSubmission} />}
 * />
 * ```
 */
export { BottomSheet } from '@bud-design/ui';
export type {
  BottomSheetHeight,
  BottomSheetMessage,
  BottomSheetProps,
} from '@bud-design/ui';

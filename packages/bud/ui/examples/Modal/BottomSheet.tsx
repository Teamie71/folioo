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
 *   - chat          : messages 필수. 아래 두 전송 방식 중 하나를 사용한다.
 *     - onSendMessage(message) + 선택 onAttach()는 기존 텍스트 전송과 첨부 버튼을 연결한다.
 *     - onSend({ text, attachment }) + 선택 filePicker는 텍스트와 파일을 전송한다.
 *       onSend는 동기 또는 비동기로 처리하며, false를 반환하면 입력을 유지하고 실패를 표시한다.
 *       filePicker는 { accept? }, { onClick }, false를 받는다. 생략하면 기본 파일 선택을 사용한다.
 *     - isGenerating은 생성 중 상태를 표시한다. onStop을 전달하면 중지 버튼을 사용할 수 있다.
 *
 * @example 조합
 * ```tsx
 * // Reward
 * <BottomSheet open={open} onOpenChange={setOpen} variant="reward" title="리워드 지급" message="이용권이 지급되었어요." validityMessage="유효기간 30일" onAction={onConfirm} />
 *
 * // Agent (준비 중)
 * <BottomSheet open={open} onOpenChange={setOpen} variant="agent" feedbackHref="/feedback" />
 *
 * // Agent (기존 텍스트 전송)
 * <BottomSheet open={open} onOpenChange={setOpen} variant="agent" content="chat" messages={messages} onSendMessage={handleSend} onAttach={handleAttach} />
 *
 * // Agent (텍스트·파일 전송 및 생성 중지)
 * <BottomSheet open={open} onOpenChange={setOpen} variant="agent" content="chat" messages={messages} onSend={handleSubmission} filePicker={{ accept: 'application/pdf' }} isGenerating={isGenerating} onStop={handleStop} />
 * ```
 */
export { BottomSheet } from '@bud-design/ui';
export type { BottomSheetHeight, BottomSheetMessage, BottomSheetProps } from '@bud-design/ui';

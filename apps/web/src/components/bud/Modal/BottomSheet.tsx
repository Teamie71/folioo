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
 *   - chat          : messages와 composer가 필수다. composer에 TextField.Input과 FilePicker를 조합한 폼을 전달한다.
 *   - BottomSheetMessage: id, sender, text가 필수다. attachment에는 선택적으로 ReactNode를 전달한다.
 *   - 전송된 파일은 attachment에 읽기 전용 FileItem Row를 전달한다. 첨부만 보낸 메시지는 text에 빈 문자열을 전달한다.
 *   - text와 attachment를 함께 전달하면 같은 메시지에서 첨부 아래 본문을 표시한다.
 *
 * @example 조합
 * ```tsx
 * // Reward
 * <BottomSheet open={open} onOpenChange={setOpen} variant="reward" title="리워드 지급" message="이용권이 지급되었어요." validityMessage="유효기간 30일" onAction={onConfirm} />
 *
 * // Agent (준비 중)
 * <BottomSheet open={open} onOpenChange={setOpen} variant="agent" feedbackHref="/feedback" />
 *
 * ```
 *
 * @example 사용 화면에서 채팅 입력을 조합한다.
 *
 * FilePicker의 형식·용량 제한과 실제 전송 함수는 사용 화면에서 정한다.
 * 이 예제는 PDF 1개, 최대 5MB를 허용한다. sendMessage는 전송 실패 시 예외를 던진다.
 *
 * ```tsx
 * 'use client';
 *
 * import { useRef, useState } from 'react';
 * import { Toast } from '@/components/bud/Alert/Toast';
 * import { FileItem } from '@/components/bud/Files/FileItem';
 * import { FilePicker } from '@/components/bud/Files/FilePicker';
 * import { BottomSheet, type BottomSheetMessage } from '@/components/bud/Modal/BottomSheet';
 * import { TextField } from '@/components/bud/TextField/TextField';
 *
 * type ChatSubmission = { text: string; attachment: File | null };
 *
 * export function AgentChatSheet({
 *   open,
 *   onOpenChange,
 *   sendMessage,
 * }: {
 *   open: boolean;
 *   onOpenChange: (open: boolean) => void;
 *   sendMessage: (submission: ChatSubmission) => Promise<void>;
 * }) {
 *   const [messages, setMessages] = useState<BottomSheetMessage[]>([]);
 *   const [draft, setDraft] = useState('');
 *   const [attachment, setAttachment] = useState<File | null>(null);
 *   const [sending, setSending] = useState(false);
 *   const [error, setError] = useState('');
 *   const [fileError, setFileError] = useState('');
 *   const composerRef = useRef<HTMLFormElement>(null);
 *   const canSend = !sending && Boolean(draft.trim() || attachment);
 *
 *   return (
 *     <BottomSheet
 *       open={open}
 *       onOpenChange={onOpenChange}
 *       variant='agent'
 *       content='chat'
 *       messages={messages}
 *       composer={
 *         <form
 *           ref={composerRef}
 *           onSubmit={async (event) => {
 *             event.preventDefault();
 *             if (!canSend) return;
 *
 *             const text = draft.trim();
 *             setSending(true);
 *             setError('');
 *             try {
 *               await sendMessage({ text, attachment });
 *               const message: BottomSheetMessage = {
 *                 id: crypto.randomUUID(),
 *                 sender: 'user',
 *                 text,
 *                 attachment: attachment ? (
 *                   <FileItem appearance='Row' fileName={attachment.name} />
 *                 ) : undefined,
 *               };
 *               setMessages((current) => [...current, message]);
 *               setDraft('');
 *               setAttachment(null);
 *             } catch {
 *               setError('메시지를 보내지 못했어요.');
 *             } finally {
 *               setSending(false);
 *             }
 *           }}
 *         >
 *           {attachment &&
 *             (sending ? (
 *               <FileItem appearance='Row' fileName={attachment.name} />
 *             ) : (
 *               <FileItem
 *                 appearance='Row'
 *                 fileName={attachment.name}
 *                 showRemove
 *                 onRemove={() => setAttachment(null)}
 *               />
 *             ))}
 *           <TextField.Input
 *             aria-label='에이전트 채팅 입력'
 *             maxLength={500}
 *             readOnly={sending}
 *             value={draft}
 *             onChange={(event) => setDraft(event.currentTarget.value)}
 *             onKeyDown={(event) => {
 *               if (
 *                 event.key === 'Enter' &&
 *                 !event.shiftKey &&
 *                 !event.nativeEvent.isComposing &&
 *                 event.keyCode !== 229
 *               ) {
 *                 event.preventDefault();
 *                 event.currentTarget.form?.requestSubmit();
 *               }
 *             }}
 *           />
 *           <FilePicker
 *             appearance='Icon'
 *             policy={{ accept: '.pdf', maxFiles: 1, maxSizeBytes: 5 * 1024 ** 2 }}
 *             disabled={sending}
 *             onFilesSelect={([file]) => {
 *               setAttachment(file ?? null);
 *               setFileError('');
 *             }}
 *             onValidationError={() => setFileError('5MB 이하의 PDF 파일을 선택해 주세요.')}
 *           />
 *           <button type='submit' disabled={!canSend}>보내기</button>
 *           {fileError && (
 *             <Toast
 *               placement='anchor'
 *               anchor={composerRef}
 *               message={fileError}
 *               showIcon
 *               duration={3500}
 *               onOpenChange={(nextOpen) => {
 *                 if (!nextOpen) setFileError('');
 *               }}
 *             />
 *           )}
 *           {error && <p role='alert'>{error}</p>}
 *         </form>
 *       }
 *     />
 *   );
 * }
 * ```
 */
export { BottomSheet } from '@bud-design/ui';
export type {
  BottomSheetHeight,
  BottomSheetMessage,
  BottomSheetProps,
} from '@bud-design/ui';

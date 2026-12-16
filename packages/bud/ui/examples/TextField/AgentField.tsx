/**
 * AgentField (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - layout은 'panel' | 'wide' | 'sheet'를 지원한다. 기본값은 'panel'이다.
 * - onSend는 필수이며 text와 attachment를 전달받는다. false를 반환하거나 요청이
 *   실패하면 입력 내용을 유지하고 오류를 표시한다.
 * - filePicker에 accept를 주면 기본 파일 선택 창에 형식을 전달한다. onClick으로
 *   파일 선택을 직접 연결하거나 false로 첨부를 비활성화할 수 있다.
 * - isGenerating이면 보내기 버튼을 중지 버튼으로 바꾼다. onStop으로 중지를 연결한다.
 * - Enter는 전송, Shift+Enter는 줄바꿈이다. 문자 입력은 최대 500자다.
 *
 * @example 경험 에이전트와 모바일 시트
 * ```tsx
 * <AgentField
 *   layout="panel"
 *   filePicker={{ accept: 'application/pdf,.pdf' }}
 *   onSend={sendMessage}
 *   isGenerating={isGenerating}
 *   onStop={stopGeneration}
 * />
 * <AgentField layout="sheet" filePicker={false} onSend={sendMessage} />
 * ```
 */
export { AgentField } from '@bud-design/ui';
export type { AgentFieldProps, AgentFieldSubmission } from '@bud-design/ui';

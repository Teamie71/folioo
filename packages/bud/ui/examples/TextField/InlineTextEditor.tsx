/**
 * InlineTextEditor (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - label, value, onSave는 필수다. onSave의 변경값을 외부 상태에 반영한다.
 * - 기본 조합은 size="m", width="fixed", device="pc"다. Fixed는 모바일을 지원한다.
 * - size="l", width="hug"는 PC 제목처럼 내용 길이에 따라 너비가 바뀌는 곳에 쓴다.
 * - mode와 onModeChange로 'display' | 'edit' 전환을 제어할 수 있다.
 * - maxLength는 화면이 지정한다. 프로필 이름은 25자, 첨삭 제목은 20자다.
 * - 저장 전에 앞뒤 공백을 정리한다. 공백만 입력하면 저장 버튼이 비활성화된다.
 * - Enter로 저장하고 Escape로 취소한다. onSave가 false를 반환하면 편집을 유지한다.
 *
 * @example 프로필 이름과 첨삭 제목
 * ```tsx
 * <InlineTextEditor label="프로필 이름" value={name} onSave={setName} maxLength={25} />
 * <InlineTextEditor label="프로필 이름" device="mobile" value={name} onSave={setName} maxLength={25} />
 * <InlineTextEditor label="첨삭 제목" size="l" width="hug" value={title} onSave={setTitle} maxLength={20} />
 * ```
 */
export { InlineTextEditor } from '@bud-design/ui';
export type { InlineTextEditorMode, InlineTextEditorProps } from '@bud-design/ui';

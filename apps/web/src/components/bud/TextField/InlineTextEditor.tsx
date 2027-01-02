/**
 * InlineTextEditor (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - label, value, onSave는 필수다. onSave의 변경값을 외부 상태에 반영한다.
 * - 기본 M · Fixed · PC 조합의 표시 높이는 24px이다. 편집으로 전환해도 텍스트와
 *   버튼 위치를 유지한다. PC의 긴 값은 한 줄 말줄임으로 표시한다.
 * - M · Fixed · Mobile은 긴 값이 줄바꿈된다. 버튼 간격은 표시 20px, 편집 16px이다.
 * - size="l", width="hug"는 PC 제목처럼 내용 길이에 따라 너비가 바뀌는 곳에 쓴다.
 * - mode와 onModeChange로 'display' | 'edit' 전환을 제어할 수 있다.
 * - editButton은 수정 버튼을 보여 주는 때다. 기본값 'hover'는 값에 마우스를 올리면 보이고(첨삭 제목),
 *   'always'는 항상 보인다(프로필 이름). 터치 기기에서는 항상 보인다.
 * - maxLength는 화면이 지정한다. 프로필 이름은 25자, 첨삭 제목은 20자다.
 * - 저장 전에 앞뒤 공백을 정리한다. 공백만 입력하면 저장 버튼이 비활성화된다.
 * - Enter로 저장하고 Escape로 취소한다. onSave가 false를 반환하면 편집을 유지한다.
 *
 * @example 프로필 이름과 첨삭 제목
 * ```tsx
 * <InlineTextEditor label="프로필 이름" editButton="always" value={name} onSave={setName} maxLength={25} />
 * <InlineTextEditor label="프로필 이름" device="mobile" editButton="always" value={name} onSave={setName} maxLength={25} />
 * <InlineTextEditor label="첨삭 제목" size="l" width="hug" value={title} onSave={setTitle} maxLength={20} />
 * ```
 */
export { InlineTextEditor } from '@bud-design/ui';
export type {
  InlineTextEditorMode,
  InlineTextEditorProps,
} from '@bud-design/ui';

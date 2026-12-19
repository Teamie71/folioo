/**
 * TextField (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * - 기본 외형('box')은 여러 줄 입력을 제공한다. label은 필수다. showLabel={false}면
 *   aria-label 또는 aria-labelledby로 이름을 지정한다.
 * - description은 라벨과 함께 표시한다. showDescription={false}로 숨길 수 있다.
 * - state="invalid"에는 errorMessage가 필요하다. showValue는 편집 없이 값을 표시한다.
 * - appearance="line"은 한 줄 입력이다. aria-label 또는 aria-labelledby가 필요하다.
 * - box와 line에서 required는 기본 true다.
 * - TextField.Input은 PDF 불릿처럼 다른 컴포넌트 안에 넣는 여러 줄 입력이다.
 *   자체 라벨과 외곽 박스 없이 입력 내용에 따라 높이가 늘어난다.
 * - 경험 맵 본문은 TextField.Input을 블록 안에 배치한다. 블록의 :focus-within에
 *   color.border.focus를 적용하고 이 조합에서 입력의 내부 포커스 링을 제거한다.
 * - 에이전트 화면에서는 TextField.Input, FilePicker, FileItem Row와 버튼을 조합한다.
 *
 * @example 채용공고 입력, 기타 의견, PDF 불릿
 * ```tsx
 * <TextField
 *   label="Job Description"
 *   description="담당할 업무, 자격요건, 우대사항을 확인해 주세요."
 *   placeholder="채용공고의 JD를 복사 후 붙여넣기 해주세요."
 *   minHeight="23.625rem"
 * />
 * <TextField appearance="line" aria-label="기타 의견" placeholder="기타 의견을 입력해 주세요." required={false} />
 * <TextField.Input aria-label="상세정보 불릿 1" placeholder="내용을 입력하세요." />
 * ```
 */
export { TextField } from '@bud-design/ui';
export type {
  TextFieldInputProps,
  TextFieldProps,
} from '@bud-design/ui';

/**
 * FilePicker (BUD: @bud-design/ui)
 * Area는 기본 라벨이 있는 파일 선택 영역이다. Icon은 접근성 이름이 '파일 첨부'인 클립이다.
 * 화면에서 policy로 accept, maxFiles, maxSizeBytes를 전달한다.
 * 검증을 통과하면 onFilesSelect가 실행되며, 오류는 onValidationError로 받는다.
 * 드롭 영역에서도 같은 policy로 validateFileSelection을 호출할 수 있다.
 *
 * @example
 * <FilePicker policy={pdfPolicy} onFilesSelect={selectPdf} onValidationError={showPdfError} />
 * <FilePicker appearance="Icon" ref={pickerRef} policy={agentPolicy} onFilesSelect={attachFile} />
 */
export { FilePicker, validateFileSelection } from '@bud-design/ui';
export type {
  FilePickerError,
  FilePickerHandle,
  FilePickerPolicy,
  FilePickerProps,
} from '@bud-design/ui';

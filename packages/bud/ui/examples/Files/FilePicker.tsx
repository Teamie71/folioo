/**
 * FilePicker (BUD: @bud-design/ui)
 * Area는 기본 라벨이 있는 파일 선택 영역이다. Icon은 접근성 이름이 '파일 첨부'인 클립이다.
 * 화면에서 policy로 accept, maxFiles, maxSizeBytes를 전달한다.
 * onFilesSelect는 검증을 통과한 File[]를 전달한다. 오류는 onValidationError로 받는다.
 * 첨삭은 패널 오류 문구를, 에이전트는 Toast를 표시한다. 드롭에도 같은 policy를 쓴다.
 * PDF 내용 확인처럼 화면별 검사가 있으면 선택과 드롭 양쪽에서 같은 함수를 호출한다.
 *
 * @example
 * <FilePicker policy={pdfPolicy} onFilesSelect={selectPdf} onValidationError={showPdfError} />
 * <FilePicker appearance="Icon" ref={pickerRef} policy={agentPolicy} onFilesSelect={replaceAttachment} onValidationError={showAgentToast} />
 */
export { FilePicker, validateFileSelection } from '@bud-design/ui';
export type {
  FilePickerError,
  FilePickerHandle,
  FilePickerPolicy,
  FilePickerProps,
} from '@bud-design/ui';

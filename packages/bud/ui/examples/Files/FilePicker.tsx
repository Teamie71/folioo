/**
 * FilePicker (BUD: @bud-design/ui)
 * Area는 기본 라벨이 있는 파일 선택 영역이다. Icon은 접근성 이름이 '파일 첨부'인 클립이다.
 * 화면에서 policy로 accept, maxFiles, maxSizeBytes를 전달한다.
 * onFilesSelect는 검증을 통과한 File[]를 전달한다. 오류는 onValidationError로 받는다.
 * 첨삭은 패널에 InlineNotice(appearance="text", size="m", 16/24px)를 표시한다.
 * 에이전트는 Toast를 표시한다. 드롭에도 같은 policy를 쓴다.
 * PDF 내용 확인처럼 화면별 검사가 있으면 선택과 드롭 양쪽에서 같은 함수를 호출한다.
 * 첨삭은 PDF 한 개(10 MiB) 선택 후 같은 자리에 FileItem Tile을 표시한다.
 * 에이전트는 첨부 한 개(5 MiB)를 FileItem Row로 표시한다. 취소하거나 새 파일이
 * 검사에 실패하면 기존 첨부를 유지한다.
 * 클릭·Enter·Space로 탐색기를 열 수 있다. 닫히면 트리거에 포커스가 돌아오고
 * 같은 파일도 다시 선택할 수 있다. 예시 버튼은 문구를 채운 뒤 ref.current?.open()을 호출한다.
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

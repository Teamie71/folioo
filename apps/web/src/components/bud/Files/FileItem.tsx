/**
 * FileItem (BUD: @bud-design/ui)
 * 확장자를 포함한 파일명을 fileName으로 전달한다. 파일명을 복원할 수 없으면 화면에서 'PDF 파일'을 전달한다.
 * 전송 전·업로드 중 Row는 showRemove와 onRemove로 즉시 제거한다.
 * 업로드 중은 status="uploading"으로 좌측 Brand Spinner(20)를 표시하고,
 * 전달 실패는 status="error" · statusText="전달 안 됨" · action(XS ActionButton)으로 표시한다.
 * 보낸 Row는 제거 버튼 없이 표시하며 화면에서 확보한 크기는 fileSize로 추가한다.
 * Tile은 showRemove와 onRemove가 필수다. onRemove에서 ConfirmModal을 열고,
 * 취소 후에는 제거 버튼에, 삭제 완료 후에는 다시 나타난 FilePicker에 포커스를 둔다.
 * Tile의 긴 이름은 줄바꿈한다. Row는 전체 파일명을 유지하면서 한 줄 말줄임으로 표시한다.
 *
 * @example
 * <FileItem fileName="제목.pdf" fileSize="1.2 MB" />
 * <FileItem fileName="서버에서 복원한 첨부.pdf" />
 * <FileItem fileName="첨부.pdf" fileSize="1.2 MB" showRemove onRemove={removeAttachment} />
 * <FileItem fileName="첨부.pdf" fileSize="1.2 MB" status="uploading" showRemove onRemove={cancelUpload} />
 * <FileItem
 *   fileName="첨부.pdf"
 *   status="error"
 *   statusText="전달 안 됨"
 *   action={<ActionButton size="xs" variant="neutralOutline" onClick={retryUpload}>다시 시도</ActionButton>}
 * />
 * <FileItem appearance="Tile" fileName="포트폴리오.pdf" showRemove onRemove={openConfirm} />
 */
export { FileItem } from '@bud-design/ui';
export type { FileItemProps, FileItemStatus } from '@bud-design/ui';

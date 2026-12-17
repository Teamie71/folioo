/**
 * FileItem (BUD: @bud-design/ui)
 * 확장자를 포함한 파일명을 fileName으로 전달한다. 파일명을 복원할 수 없으면 화면에서 'PDF 파일'을 전달한다.
 * Row는 기본값으로 제거 버튼 없이 표시하며, 화면에서 확보한 크기는 fileSize로 추가한다.
 * Tile은 showRemove와 onRemove가 필수다. Row에서도 제거가 필요할 때 같은 Props를 전달한다.
 * 즉시 제거하거나 onRemove에서 ConfirmModal을 연다. 확인 취소 후 제거 버튼에,
 * 제거 완료 후에는 다시 표시한 FilePicker에 포커스를 둔다.
 *
 * @example
 * <FileItem fileName="제목.pdf" fileSize="1.2 MB" />
 * <FileItem fileName="서버에서 복원한 첨부.pdf" />
 * <FileItem fileName="첨부.pdf" fileSize="1.2 MB" showRemove onRemove={removeAttachment} />
 * <FileItem appearance="Tile" fileName="포트폴리오.pdf" showRemove onRemove={openConfirm} />
 */
export { FileItem } from '@bud-design/ui';
export type { FileItemProps } from '@bud-design/ui';

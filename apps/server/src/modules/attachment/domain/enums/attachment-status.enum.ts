export enum AttachmentStatus {
    /** 업로드 URL 발급 후 업로드 확인 전 */
    PENDING = 'PENDING',
    /** 검증이 끝나 사용 가능 */
    READY = 'READY',
    /** 삭제 예정. 새로 사용할 수 없다 */
    DELETE_PENDING = 'DELETE_PENDING',
    /** 마지막 GCS 삭제 요청까지 성공 */
    DELETED = 'DELETED',
}

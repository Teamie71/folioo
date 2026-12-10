/**
 * 경험정리 첨부 정책 (FO-185, 2026-11-30 / FO-233, 2026-12-10)
 *
 * 파일 형식은 AI 서버(apps/ai/features/experience_map/config.py)와 같아야 한다.
 * 파일당·턴당·사용자 전체 용량 제한은 없다(FO-233). 다만 size_bytes 컬럼이 INT라
 * 한 파일은 ATTACHMENT_SIZE_BYTES_COLUMN_MAX(약 2GB)까지 저장할 수 있다.
 */

/** size_bytes 컬럼(INT)에 저장할 수 있는 최대값. 정책상 제한이 아니라 저장 한계다. */
export const ATTACHMENT_SIZE_BYTES_COLUMN_MAX = 2_147_483_647;

/** 파일명 최대 길이 (DB 컬럼 길이와 같다) */
export const ATTACHMENT_FILENAME_MAX_LENGTH = 255;

/** MIME → 허용 확장자 */
export const ATTACHMENT_ALLOWED_TYPES: Readonly<Record<string, readonly string[]>> = {
    'application/pdf': ['.pdf'],
    'image/png': ['.png'],
    'image/jpeg': ['.jpg', '.jpeg'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
    'text/plain': ['.txt'],
    'text/markdown': ['.md'],
};

/** PUT URL 유효 시간 */
export const ATTACHMENT_UPLOAD_URL_TTL_MS = 5 * 60 * 1000;

/** AI 서버용 GET URL 유효 시간. AI는 파일을 읽기 직전에 resolve로 새 URL을 받는다 */
export const ATTACHMENT_DOWNLOAD_URL_TTL_MS = 5 * 60 * 1000;

/** 한 턴(request_id)에 연결할 수 있는 첨부 수 (FO-233) */
export const ATTACHMENT_MAX_PER_REQUEST = 5;

/** PENDING 업로드 기한. 이 시각이 지나면 complete를 거절하고 정리 작업이 지운다 */
export const ATTACHMENT_PENDING_TTL_MS = 15 * 60 * 1000;

/** READY 후 전송하지 않은 파일을 자동 삭제하기까지의 시간 */
export const ATTACHMENT_UNSENT_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * 업로드 남용 방지 제한. 저장 한도가 아니다(총용량·보관 개수는 제한하지 않는다).
 * - 최근 1시간 동안 발급할 수 있는 업로드 URL 수
 * - 동시에 가질 수 있는 업로드 대기(PENDING, 기한 안) 파일 수
 */
export const ATTACHMENT_ISSUE_LIMIT_PER_HOUR = 30;
export const ATTACHMENT_ISSUE_WINDOW_MS = 60 * 60 * 1000;
export const ATTACHMENT_MAX_ACTIVE_PENDING = 5;

/** complete에서 형식 확인을 위해 읽는 파일 앞부분 크기 */
export const ATTACHMENT_HEAD_BYTES = 1024;

/**
 * 티켓 만료 뒤에도 사용 중으로 보는 여유 시간 (FO-190).
 * 티켓을 받은 프론트가 만료 직전에 AI 서버로 보내면, AI 서버가 요청 기록을 만들기까지 시간이 걸린다.
 * 이 사이에 파일이 삭제·만료 처리되지 않게 한다.
 */
export const ATTACHMENT_TICKET_GRACE_MS = 2 * 60 * 1000;

/** 목록 조회 기본·최대 개수 */
export const ATTACHMENT_LIST_DEFAULT_LIMIT = 20;
export const ATTACHMENT_LIST_MAX_LIMIT = 100;

/** 만료 처리 작업이 한 번에 처리하는 행 수 */
export const ATTACHMENT_EXPIRE_BATCH_SIZE = 100;

/** GCS 삭제 작업이 한 번에 가져가는 행 수 */
export const ATTACHMENT_DELETE_BATCH_SIZE = 20;

/**
 * GCS 삭제를 가져간 작업이 결과를 기록하지 못하고 멈췄을 때, 다른 작업이 다시 가져가기까지의 시간.
 * 가져갈 때 next_delete_at을 이만큼 미룬다.
 */
export const ATTACHMENT_DELETE_CLAIM_MS = 5 * 60 * 1000;

/** GCS 삭제 실패 시 재시도 간격: 2^실패횟수 분, 최대 1시간 */
export const ATTACHMENT_DELETE_RETRY_BASE_MS = 60 * 1000;
export const ATTACHMENT_DELETE_RETRY_MAX_MS = 60 * 60 * 1000;

/**
 * 업로드 URL 만료 뒤에도 늦게 끝나는 PUT을 기다리는 시간.
 * 업로드 URL은 upload_url_expires_at까지 쓸 수 있으므로, 그 전에 GCS에서 지워도 사용자가 다시 올릴 수 있다.
 * upload_url_expires_at + 이 시간이 지나기 전에 삭제했다면 그 시각에 한 번 더 지운 뒤 DELETED로 바꾼다.
 */
export const ATTACHMENT_LATE_UPLOAD_WINDOW_MS = 10 * 60 * 1000;

/** GCS 삭제가 이 횟수 이상 연속으로 실패하면 error 로그를 남긴다 */
export const ATTACHMENT_DELETE_ALERT_ATTEMPTS = 5;

export function normalizeContentType(contentType: string): string {
    return contentType.split(';')[0].trim().toLowerCase();
}

export function extensionOf(filename: string): string {
    const dot = filename.lastIndexOf('.');
    return dot >= 0 ? filename.slice(dot).toLowerCase() : '';
}

/** MIME과 확장자의 조합이 허용 목록에 있는지 확인한다. */
export function isAllowedType(filename: string, contentType: string): boolean {
    // `constructor` 같은 상속된 키가 허용 목록으로 조회되지 않게 자체 키만 본다.
    if (!Object.prototype.hasOwnProperty.call(ATTACHMENT_ALLOWED_TYPES, contentType)) {
        return false;
    }
    return ATTACHMENT_ALLOWED_TYPES[contentType].includes(extensionOf(filename));
}

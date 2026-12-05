/**
 * 경험정리 첨부 정책 (FO-185, 2026-11-30)
 *
 * 파일 형식과 크기는 AI 서버(apps/ai/features/experience_map/config.py)와 같아야 한다.
 * 첨삭은 현재 10MB까지 받으므로 첨삭에 첨부를 연결할 때는 용도별 제한을 따로 둔다.
 */

/** 파일당 최대 크기. 정확히 5MB는 허용한다. */
export const ATTACHMENT_MAX_SIZE_BYTES = 5 * 1024 * 1024;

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
};

/** PUT URL 유효 시간 */
export const ATTACHMENT_UPLOAD_URL_TTL_MS = 5 * 60 * 1000;

/** AI 서버용 GET URL 유효 시간. AI는 파일을 읽기 직전에 resolve로 새 URL을 받는다 */
export const ATTACHMENT_DOWNLOAD_URL_TTL_MS = 5 * 60 * 1000;

/** 한 턴(request_id)에 연결할 수 있는 첨부 수 */
export const ATTACHMENT_MAX_PER_REQUEST = 1;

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

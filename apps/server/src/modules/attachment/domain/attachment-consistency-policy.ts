/**
 * 첨부 GCS·DB 불일치 점검 정책 (FO-192, 2026-12-29)
 *
 * 첨부 정책(attachment-policy.ts)과 따로 둔다. 점검 작업만 쓰는 값이다.
 */

/** 점검 대상 GCS 경로. 첨부 원본은 `attachments/{id}`에 있다(Attachment.objectKeyOf) */
export const ATTACHMENT_OBJECT_PREFIX = 'attachments/';

/** 각 서버가 점검할 차례인지 확인하는 주기 */
export const ATTACHMENT_CONSISTENCY_TICK_MS = 10 * 60 * 1000;

/** 마지막 성공 뒤 이 시간이 지나야 다시 점검한다(하루 한 번) */
export const ATTACHMENT_CONSISTENCY_RUN_INTERVAL_MS = 23 * 60 * 60 * 1000;

/** 마지막 성공 뒤 이 시간이 지나면 점검이 멈췄다고 알린다 */
export const ATTACHMENT_CONSISTENCY_STALL_MS = 26 * 60 * 60 * 1000;

/** 실패·지연 알림을 다시 보내기까지의 시간(하루 한 번) */
export const ATTACHMENT_CONSISTENCY_ALERT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** 점검 선점 시간. 목록 한 쪽을 처리할 때마다 연장한다 */
export const ATTACHMENT_CONSISTENCY_LEASE_MS = 10 * 60 * 1000;

/** 점검이 실패하면 이 시간 뒤에 다시 시도한다 */
export const ATTACHMENT_CONSISTENCY_RETRY_MS = 60 * 60 * 1000;

/**
 * GCS에만 있거나 DELETED인데 남은 객체는 생성 후 이 시간이 지난 것만 알린다.
 * 방금 올린 파일이나 늦은 업로드를 잘못 알리지 않기 위해서다.
 */
export const ATTACHMENT_CONSISTENCY_MIN_OBJECT_AGE_MS = 24 * 60 * 60 * 1000;

/** 정리 작업이 이 시간 넘게 처리하지 못한 PENDING·DELETE_PENDING은 정체로 센다 */
export const ATTACHMENT_CONSISTENCY_BACKLOG_MS = 60 * 60 * 1000;

/** GCS 목록 한 쪽의 객체 수 */
export const ATTACHMENT_CONSISTENCY_PAGE_SIZE = 1000;

/** READY 행을 한 번에 읽는 수 */
export const ATTACHMENT_CONSISTENCY_READY_BATCH_SIZE = 1000;

/** READY 불일치 후보를 GCS·DB에서 다시 확인하는 최대 개수. 넘는 후보는 확인하지 않은 건수로만 센다 */
export const ATTACHMENT_CONSISTENCY_RECHECK_LIMIT = 200;

/** 알림·결과에 남기는 유형별 첨부 id 샘플 수 */
export const ATTACHMENT_CONSISTENCY_SAMPLE_SIZE = 5;

/** 결과에 저장하는 실패 메시지 최대 길이 */
export const ATTACHMENT_CONSISTENCY_ERROR_MAX_LENGTH = 300;

// 활동 삭제 시 AI 요청 중단 통지 정책 (FO-235)

// AI 서버 중단 API. /api/v1을 붙이지 않는다.
export const AI_CANCEL_PATH = '/internal/experience-map/requests/cancel';
export const AI_CANCEL_TIMEOUT_MS = 5_000;

// 재전송 간격: 10초에서 시작해 2배씩, 최대 1시간.
export const CANCEL_RETRY_BASE_MS = 10_000;
export const CANCEL_RETRY_MAX_MS = 60 * 60_000;
// 처음 기록한 뒤 24시간 안에 전달하지 못하면 포기한다. AI 요청은 길어야 수십 초, 서버가 죽어도 lease 5분 뒤
// 끝난 것으로 처리되므로 그 뒤에는 멈출 요청이 남지 않는다. 늦은 commit은 기록이 남아 있는 동안 계속 막는다.
export const CANCEL_GIVE_UP_MS = 24 * 60 * 60_000;
// 보관 기간. 지난 행은 상태와 관계없이 지운다.
export const CANCEL_RETENTION_MS = 7 * 24 * 60 * 60_000;

export const CANCEL_DELIVERY_INTERVAL_MS = 10_000;
export const CANCEL_CLEANUP_INTERVAL_MS = 60 * 60_000;
export const CANCEL_DELIVERY_BATCH_SIZE = 50;
// 가져간 행을 다른 서버가 다시 가져가지 않도록 미뤄 두는 시간. 전송 제한 시간보다 길어야 한다.
export const CANCEL_CLAIM_MS = 60_000;

// n번째 실패 뒤 다음 시도까지의 간격
export function cancelRetryDelayMs(attempts: number): number {
    return Math.min(CANCEL_RETRY_BASE_MS * 2 ** Math.max(attempts - 1, 0), CANCEL_RETRY_MAX_MS);
}

/**
 * 운영 알림 인터페이스 (FO-192). 구현은 `src/infra/alert`에 있다.
 *
 * 지금 구현은 error 로그와 Sentry warning 이벤트를 남긴다.
 * 디스코드 Webhook 직접 전송(FO-102, `DISCORD_WEBHOOK_URL`)이 들어오면 같은 포트의 구현을 바꿔 연결한다.
 */

export type OperationalAlert = {
    /** 알림 종류. Sentry에서 같은 종류를 한 이슈로 묶는 기준이다. 예: `attachment-consistency.mismatch` */
    key: string;
    title: string;
    /** 본문 줄. 파일명·서명 URL·버킷 이름·토큰·사용자 ID를 넣지 않는다 */
    lines: string[];
    /** 검색·집계용 값. 본문과 같은 기준으로 민감한 값을 넣지 않는다 */
    data?: Record<string, string | number | boolean>;
};

export abstract class AlertNotifierPort {
    /** 알림을 보낸다. 전송에 실패해도 예외를 던지지 않는다(호출한 작업을 막지 않는다). */
    abstract notify(alert: OperationalAlert): Promise<void>;
}

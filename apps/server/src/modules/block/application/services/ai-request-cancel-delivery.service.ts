import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { runOnTransactionCommit } from 'typeorm-transactional';
import { AiRelayPort } from 'src/common/ports/ai-relay.port';
import {
    AiRequestCancelEventRepository,
    ClaimedCancelEvent,
} from '../../infrastructure/repositories/ai-request-cancel-event.repository';
import {
    AI_CANCEL_PATH,
    AI_CANCEL_TIMEOUT_MS,
    CANCEL_CLAIM_MS,
    CANCEL_CLEANUP_INTERVAL_MS,
    CANCEL_DELIVERY_BATCH_SIZE,
    CANCEL_DELIVERY_INTERVAL_MS,
    CANCEL_GIVE_UP_MS,
    CANCEL_RETENTION_MS,
    cancelRetryDelayMs,
} from '../../domain/ai-request-cancel-policy';

export type CancelDeliveryOutcome = 'DELIVERED' | 'RETRY' | 'GAVE_UP';

// 다시 보내면 성공할 수 있는 응답. 404는 AI 서버에 중단 API가 아직 배포되지 않은 경우다.
const RETRYABLE_STATUSES = new Set([404, 408, 425, 429]);

/**
 * AI 서버에 요청 중단 통지를 보낸다 (FO-235, 스펙 4).
 *
 * - 활동 삭제가 커밋되면 바로 보내고, 실패한 통지는 10초마다 도는 작업이 다시 보낸다.
 * - 202(2xx)면 전달 완료. 종료 폴링은 하지 않는다.
 * - 404·408·425·429·5xx·시간 초과·연결 실패는 같은 event_id와 같은 본문으로 다시 보낸다.
 *   처음 기록하고 24시간이 지나면 보내지 않고 포기한다. 재전송 시각도 24시간을 넘기지 않는다.
 * - 그 외 4xx(401 인증, 409 같은 event_id에 다른 본문, 422 형식 오류)는 다시 보내도 같으므로 포기하고 error 로그를 남긴다.
 *
 * 서버가 여러 대여도 FOR UPDATE SKIP LOCKED와 next_attempt_at 선점으로 같은 통지를 동시에 보내지 않는다.
 * 통지는 한 번에 하나씩 가져가 바로 보낸다. 여러 개를 한꺼번에 선점하면 앞선 전송이 늦어지는 동안 뒤 통지의
 * 선점(1분)이 끝나 다른 서버가 다시 가져갈 수 있다. 한 건은 전송 제한 시간(5초) 안에 끝나므로 선점이 유지된다.
 * AI 서버를 호출하는 동안에는 DB 트랜잭션을 열어 두지 않는다.
 */
@Injectable()
export class AiRequestCancelDeliveryService {
    private readonly logger = new Logger(AiRequestCancelDeliveryService.name);
    private delivering = false;
    private cleaning = false;

    constructor(
        private readonly cancelEventRepository: AiRequestCancelEventRepository,
        private readonly aiRelayPort: AiRelayPort
    ) {}

    /** 현재 트랜잭션(활동 삭제)이 커밋되면 이 통지들을 바로 보낸다. 실패해도 재전송 작업이 이어받는다. */
    scheduleAfterCommit(eventIds: string[]): void {
        if (eventIds.length === 0) {
            return;
        }
        runOnTransactionCommit(() => {
            this.deliver(eventIds).catch((error: unknown) =>
                this.logger.error(
                    'AI 요청 중단 통지 즉시 전송 실패',
                    error instanceof Error ? error.stack : undefined
                )
            );
        });
    }

    @Interval(CANCEL_DELIVERY_INTERVAL_MS)
    async runDelivery(): Promise<void> {
        if (this.delivering) return;
        this.delivering = true;
        try {
            await this.deliver();
        } catch (error) {
            this.logger.error(
                'AI 요청 중단 통지 재전송 작업 실패',
                error instanceof Error ? error.stack : undefined
            );
        } finally {
            this.delivering = false;
        }
    }

    @Interval(CANCEL_CLEANUP_INTERVAL_MS)
    async runCleanup(): Promise<void> {
        if (this.cleaning) return;
        this.cleaning = true;
        try {
            const deleted = await this.cancelEventRepository.deleteOlderThan(CANCEL_RETENTION_MS);
            if (deleted > 0) {
                this.logger.log(`보관 기간이 지난 AI 요청 중단 통지 ${deleted}건 삭제`);
            }
        } catch (error) {
            this.logger.error(
                'AI 요청 중단 통지 정리 실패',
                error instanceof Error ? error.stack : undefined
            );
        } finally {
            this.cleaning = false;
        }
    }

    /**
     * 보낼 차례인 통지(eventIds가 있으면 그 통지만)를 한 번에 하나씩 가져가 보낸다. 한 번에 최대 50건.
     * 결과별 개수를 돌려준다.
     */
    async deliver(eventIds?: string[]): Promise<Record<CancelDeliveryOutcome, number>> {
        const result: Record<CancelDeliveryOutcome, number> = {
            DELIVERED: 0,
            RETRY: 0,
            GAVE_UP: 0,
        };
        for (let i = 0; i < CANCEL_DELIVERY_BATCH_SIZE; i += 1) {
            const [event] = await this.cancelEventRepository.claimDue(1, CANCEL_CLAIM_MS, eventIds);
            if (!event) {
                break;
            }
            try {
                result[await this.deliverOne(event)] += 1;
            } catch (error) {
                // 결과 기록이 실패하면 선점 시간이 지난 뒤 다시 가져간다.
                this.logger.error(
                    `AI 요청 중단 통지 결과 기록 실패 (eventId=${event.eventId})`,
                    error instanceof Error ? error.stack : undefined
                );
            }
        }
        return result;
    }

    private async deliverOne(event: ClaimedCancelEvent): Promise<CancelDeliveryOutcome> {
        // 24시간이 지났으면 보내지 않는다. 작업이 오래 멈췄다가 다시 돈 경우도 여기서 걸러진다.
        const remainingMs = event.createdAt.getTime() + CANCEL_GIVE_UP_MS - Date.now();
        if (remainingMs <= 0) {
            return this.giveUp(event, 'expired after 24h');
        }

        let status: number | null = null;
        try {
            const response = await this.aiRelayPort.postJson({
                path: AI_CANCEL_PATH,
                body: {
                    event_id: event.eventId,
                    user_id: String(event.userId),
                    activity_id: event.blockId,
                    session_id: event.sessionId,
                    request_id: event.requestId,
                    reason: event.reason,
                },
                timeoutMs: AI_CANCEL_TIMEOUT_MS,
                returnHttpErrors: true,
            });
            status = response.status;
        } catch {
            // 시간 초과·연결 실패 등. 원인은 AI 연동 어댑터가 로그로 남긴다.
        }

        if (status !== null && status >= 200 && status < 300) {
            await this.cancelEventRepository.markDelivered(event.eventId);
            return 'DELIVERED';
        }
        const error = status === null ? 'request failed (timeout or network)' : `HTTP ${status}`;
        const retryable = status === null || status >= 500 || RETRYABLE_STATUSES.has(status);

        if (retryable) {
            // 다음 시도는 24시간이 되는 시각을 넘기지 않는다(DB 시각 기준, 전송에 걸린 시간 포함).
            // 그 시각에 다시 가져가면 보내지 않고 포기한다.
            await this.cancelEventRepository.markRetry(
                event.eventId,
                cancelRetryDelayMs(event.attempts + 1),
                CANCEL_GIVE_UP_MS,
                error
            );
            this.logger.warn(
                `AI 요청 중단 통지 재전송 예정 (eventId=${event.eventId}, attempts=${event.attempts + 1}, ${error})`
            );
            return 'RETRY';
        }
        return this.giveUp(event, error);
    }

    private async giveUp(event: ClaimedCancelEvent, error: string): Promise<CancelDeliveryOutcome> {
        await this.cancelEventRepository.markGaveUp(event.eventId, error);
        this.logger.error(
            `AI 요청 중단 통지 포기 (eventId=${event.eventId}, requestId=${event.requestId}, ${error})`
        );
        return 'GAVE_UP';
    }
}

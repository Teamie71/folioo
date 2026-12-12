import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
    AiRequestCancelEvent,
    CancelDeliveryStatus,
} from '../../domain/ai-request-cancel-event.entity';
import { AiExperienceRequestStatus } from '../../domain/enums/ai-experience-request-status.enum';

// 전송할 통지. 재전송해도 같은 본문을 보내도록 기록된 값만 쓴다.
export interface ClaimedCancelEvent {
    eventId: string;
    userId: number;
    requestId: string;
    sessionId: string;
    blockId: string;
    reason: string;
    attempts: number;
    createdAt: Date;
}

interface ClaimedRow {
    event_id: string;
    user_id: number;
    request_id: string;
    session_id: string;
    block_id: string;
    reason: string;
    attempts: number;
    created_at: Date;
}

const CLAIM_COLUMNS =
    'event_id, user_id, request_id, session_id, block_id::text, reason, attempts, created_at';

@Injectable()
export class AiRequestCancelEventRepository {
    constructor(
        @InjectRepository(AiRequestCancelEvent)
        private readonly cancelEventRepository: Repository<AiRequestCancelEvent>
    ) {}

    /**
     * 활동의 진행 중 요청마다 중단 통지를 기록하고 새로 기록한 event_id를 돌려준다.
     * 활동 삭제 트랜잭션 안에서, 삭제(CASCADE)보다 먼저 호출해야 요청·세션을 찾을 수 있다.
     * 같은 요청은 한 번만 기록한다(uq_ai_request_cancel_event_request).
     */
    async insertForRunningRequests(userId: number, activityId: string): Promise<string[]> {
        const rows = rowsOf<{ event_id: string }>(
            await this.cancelEventRepository.query(
                `INSERT INTO ai_request_cancel_event (user_id, request_id, session_id, block_id)
                 SELECT r.user_id, r.request_id, r.session_id, s.block_id
                   FROM ai_experience_request r
                   JOIN ai_experience_session s
                     ON s.user_id = r.user_id AND s.session_id = r.session_id
                  WHERE s.user_id = $1 AND s.block_id = $2 AND r.status = $3
                 ON CONFLICT (user_id, request_id) DO NOTHING
                 RETURNING event_id`,
                [userId, activityId, AiExperienceRequestStatus.RUNNING]
            )
        );
        return rows.map((row) => row.event_id);
    }

    async existsByUserIdAndRequestId(userId: number, requestId: string): Promise<boolean> {
        return this.cancelEventRepository.exists({ where: { userId, requestId } });
    }

    /**
     * 보낼 차례인 통지를 가져가고, 다른 서버가 다시 가져가지 않도록 next_attempt_at을 미룬다.
     * eventIds가 있으면 그 통지만 본다(활동 삭제 직후 바로 보내기).
     */
    async claimDue(
        limit: number,
        claimMs: number,
        eventIds?: string[]
    ): Promise<ClaimedCancelEvent[]> {
        if (eventIds && eventIds.length === 0) {
            return [];
        }
        const params: unknown[] = [CancelDeliveryStatus.PENDING, limit, claimMs];
        let idFilter = '';
        if (eventIds) {
            params.push(eventIds);
            idFilter = 'AND event_id = ANY($4::uuid[])';
        }
        const rows = rowsOf<ClaimedRow>(
            await this.cancelEventRepository.query(
                `UPDATE ai_request_cancel_event
                    SET next_attempt_at = now() + make_interval(secs => $3::double precision / 1000),
                        updated_at = now()
                  WHERE event_id IN (
                        SELECT event_id FROM ai_request_cancel_event
                         WHERE delivery_status = $1 AND next_attempt_at <= now() ${idFilter}
                         ORDER BY next_attempt_at
                         LIMIT $2
                           FOR UPDATE SKIP LOCKED)
                RETURNING ${CLAIM_COLUMNS}`,
                params
            )
        );
        return rows.map((row) => ({
            eventId: row.event_id,
            userId: Number(row.user_id),
            requestId: row.request_id,
            sessionId: row.session_id,
            blockId: String(row.block_id),
            reason: row.reason,
            attempts: Number(row.attempts),
            createdAt: new Date(row.created_at),
        }));
    }

    async markDelivered(eventId: string): Promise<void> {
        await this.cancelEventRepository.query(
            `UPDATE ai_request_cancel_event
                SET delivery_status = $2, attempts = attempts + 1, delivered_at = now(),
                    last_error = NULL, updated_at = now()
              WHERE event_id = $1 AND delivery_status = $3`,
            [eventId, CancelDeliveryStatus.DELIVERED, CancelDeliveryStatus.PENDING]
        );
    }

    /**
     * 실패를 기록하고 delayMs 뒤로 다시 보낼 시각을 잡는다. 처음 기록한 시각 + giveUpMs를 넘기지 않는다.
     * 기준 시각을 DB의 now()로 잡아, 전송에 걸린 시간만큼 포기 시각을 넘기는 일이 없게 한다.
     */
    async markRetry(
        eventId: string,
        delayMs: number,
        giveUpMs: number,
        error: string
    ): Promise<void> {
        await this.cancelEventRepository.query(
            `UPDATE ai_request_cancel_event
                SET attempts = attempts + 1,
                    next_attempt_at = LEAST(
                        now() + make_interval(secs => $2::double precision / 1000),
                        created_at + make_interval(secs => $3::double precision / 1000)),
                    last_error = $4, updated_at = now()
              WHERE event_id = $1 AND delivery_status = $5`,
            [eventId, delayMs, giveUpMs, error, CancelDeliveryStatus.PENDING]
        );
    }

    async markGaveUp(eventId: string, error: string): Promise<void> {
        await this.cancelEventRepository.query(
            `UPDATE ai_request_cancel_event
                SET delivery_status = $2, attempts = attempts + 1, last_error = $3, updated_at = now()
              WHERE event_id = $1 AND delivery_status = $4`,
            [eventId, CancelDeliveryStatus.GAVE_UP, error, CancelDeliveryStatus.PENDING]
        );
    }

    /** 보관 기간이 지난 행을 상태와 관계없이 지운다. 지운 행 수를 돌려준다. */
    async deleteOlderThan(retentionMs: number): Promise<number> {
        const result = await this.cancelEventRepository
            .createQueryBuilder()
            .delete()
            .where(`created_at < now() - make_interval(secs => :secs)`, {
                secs: retentionMs / 1000,
            })
            .execute();
        return result.affected ?? 0;
    }
}

function rowsOf<T>(result: unknown): T[] {
    if (Array.isArray(result) && Array.isArray(result[0])) {
        return result[0] as T[];
    }
    return Array.isArray(result) ? (result as T[]) : [];
}

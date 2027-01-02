import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import { ConsistencyBacklog, ConsistencySummary } from '../../domain/attachment-consistency';

/** 점검을 선점한 실행 */
export type ConsistencyClaim = {
    token: string;
    /** 선점한 DB 시각. 판정 기준 시각으로 쓴다 */
    startedAt: Date;
    /** 직전 결과 지문. 같은 불일치를 다시 알리지 않는 데 쓴다 */
    previousFingerprint: string | null;
};

/** 비교에 쓰는 READY 행 */
export type ReadyRow = {
    id: string;
    generation: string | null;
    updatedAt: Date;
};

/** 다시 확인할 때 읽는 행 */
export type AttachmentState = {
    status: AttachmentStatus;
    generation: string | null;
    updatedAt: Date;
};

const ms = (param: string) => `make_interval(secs => ${param}::double precision / 1000)`;

/**
 * 첨부 GCS·DB 불일치 점검(FO-192)의 상태 행(attachment_consistency_check, id = 1)과 비교용 조회.
 *
 * 선점·연장·종료는 모두 한 문장(UPDATE … RETURNING)이라 바로 커밋된다.
 * 연장·종료는 선점 토큰이 같을 때만 된다. 선점이 끝나 다른 서버가 가져갔으면 false를 돌려준다.
 */
@Injectable()
export class AttachmentConsistencyRepository {
    constructor(
        @InjectRepository(Attachment)
        private readonly attachmentRepository: Repository<Attachment>
    ) {}

    /**
     * 점검할 차례면 선점한다. 다른 서버가 선점 중이거나(lease_until), 마지막 성공 뒤
     * `intervalMs`가 지나지 않았으면 null. 실패 뒤에는 lease_until을 재시도 시각으로 두므로 그때까지 null이다.
     */
    async claim(leaseMs: number, intervalMs: number): Promise<ConsistencyClaim | null> {
        const rows = rowsOf<{
            lease_token: string;
            last_started_at: Date;
            last_fingerprint: string | null;
        }>(
            await this.attachmentRepository.query(
                `UPDATE attachment_consistency_check
                    SET lease_until = now() + ${ms('$1')},
                        lease_token = gen_random_uuid(),
                        last_started_at = now(),
                        updated_at = now()
                  WHERE id = 1
                    AND (lease_until IS NULL OR lease_until <= now())
                    AND (last_succeeded_at IS NULL OR last_succeeded_at <= now() - ${ms('$2')})
                RETURNING lease_token, last_started_at, last_fingerprint`,
                [leaseMs, intervalMs]
            )
        );
        if (rows.length === 0) {
            return null;
        }
        return {
            token: rows[0].lease_token,
            startedAt: new Date(rows[0].last_started_at),
            previousFingerprint: rows[0].last_fingerprint,
        };
    }

    /** 선점을 지금부터 `leaseMs`만큼 연장한다. 선점을 잃었거나 만료됐으면 false. */
    async renew(token: string, leaseMs: number): Promise<boolean> {
        const rows = rowsOf<{ id: number }>(
            await this.attachmentRepository.query(
                `UPDATE attachment_consistency_check
                    SET lease_until = now() + ${ms('$2')}, updated_at = now()
                  WHERE id = 1 AND lease_token = $1 AND lease_until > now()
                RETURNING id`,
                [token, leaseMs]
            )
        );
        return rows.length > 0;
    }

    /** 성공을 기록하고 선점을 푼다. `alerted`면 알림 시각도 남긴다. 선점을 잃었거나 만료됐으면 false. */
    async finishSuccess(
        token: string,
        summary: ConsistencySummary & { durationMs: number },
        fingerprint: string | null,
        alerted: boolean
    ): Promise<boolean> {
        const rows = rowsOf<{ id: number }>(
            await this.attachmentRepository.query(
                `UPDATE attachment_consistency_check
                    SET lease_until = NULL,
                        lease_token = NULL,
                        last_succeeded_at = now(),
                        last_summary = $2::jsonb,
                        last_fingerprint = $3,
                        last_alerted_at = CASE WHEN $4::boolean THEN now() ELSE last_alerted_at END,
                        updated_at = now()
                  WHERE id = 1 AND lease_token = $1 AND lease_until > now()
                RETURNING id`,
                [token, JSON.stringify(summary), fingerprint, alerted]
            )
        );
        return rows.length > 0;
    }

    /** 실패를 기록하고 `retryMs` 뒤까지 다시 선점하지 못하게 한다. 선점이 만료됐으면 기록하지 않는다. */
    async finishFailure(token: string, message: string, retryMs: number): Promise<void> {
        await this.attachmentRepository.query(
            `UPDATE attachment_consistency_check
                SET lease_until = now() + ${ms('$3')},
                    lease_token = NULL,
                    last_failed_at = now(),
                    last_error = $2,
                    updated_at = now()
              WHERE id = 1 AND lease_token = $1 AND lease_until > now()`,
            [token, message, retryMs]
        );
    }

    /** 실패 알림을 보낼 차례면 시각을 기록하고 true. 서버 여러 대 중 한 곳만 true를 받는다. */
    async markFailureAlert(cooldownMs: number): Promise<boolean> {
        const rows = rowsOf<{ id: number }>(
            await this.attachmentRepository.query(
                `UPDATE attachment_consistency_check
                    SET failure_alerted_at = now(), updated_at = now()
                  WHERE id = 1
                    AND (failure_alerted_at IS NULL OR failure_alerted_at <= now() - ${ms('$1')})
                RETURNING id`,
                [cooldownMs]
            )
        );
        return rows.length > 0;
    }

    /**
     * 마지막 성공(없으면 테이블 생성) 뒤 `stallMs`가 지났고 지연 알림을 보낼 차례면 시각을 기록하고
     * 마지막 성공 시각을 돌려준다. 아니면 undefined. 서버 여러 대 중 한 곳만 값을 받는다.
     */
    async markStallAlert(
        stallMs: number,
        cooldownMs: number
    ): Promise<{ lastSucceededAt: Date | null } | undefined> {
        const rows = rowsOf<{ last_succeeded_at: Date | null }>(
            await this.attachmentRepository.query(
                `UPDATE attachment_consistency_check
                    SET stall_alerted_at = now(), updated_at = now()
                  WHERE id = 1
                    AND COALESCE(last_succeeded_at, created_at) <= now() - ${ms('$1')}
                    AND (stall_alerted_at IS NULL OR stall_alerted_at <= now() - ${ms('$2')})
                RETURNING last_succeeded_at`,
                [stallMs, cooldownMs]
            )
        );
        if (rows.length === 0) {
            return undefined;
        }
        const last = rows[0].last_succeeded_at;
        return { lastSucceededAt: last ? new Date(last) : null };
    }

    /** id별 상태. DB에 없는 id는 결과에 없다. */
    async findStatusesByIds(ids: string[]): Promise<Map<string, AttachmentStatus>> {
        if (ids.length === 0) {
            return new Map();
        }
        const rows: Array<{ id: string; status: AttachmentStatus }> =
            await this.attachmentRepository.query(
                'SELECT id::text AS id, status FROM attachment WHERE id = ANY($1::uuid[])',
                [ids]
            );
        return new Map(rows.map((row) => [row.id, row.status]));
    }

    /**
     * id가 (`afterId`, `upToId`] 범위인 READY 행을 id 순서로 `limit`개까지 읽는다.
     * null은 범위 제한 없음이다. uuid 순서는 바이트 순서라 GCS 목록(이름 순서)과 같은 순서다.
     */
    async findReadyInRange(
        afterId: string | null,
        upToId: string | null,
        limit: number
    ): Promise<ReadyRow[]> {
        const rows: Array<{ id: string; generation: string | null; updated_at: Date }> =
            await this.attachmentRepository.query(
                `SELECT id::text AS id, generation::text AS generation, updated_at
                   FROM attachment
                  WHERE status = $1
                    AND ($2::uuid IS NULL OR id > $2::uuid)
                    AND ($3::uuid IS NULL OR id <= $3::uuid)
                  ORDER BY id
                  LIMIT $4`,
                [AttachmentStatus.READY, afterId, upToId, limit]
            );
        return rows.map((row) => ({
            id: row.id,
            generation: row.generation,
            updatedAt: new Date(row.updated_at),
        }));
    }

    async findState(id: string): Promise<AttachmentState | null> {
        const rows: Array<{
            status: AttachmentStatus;
            generation: string | null;
            updated_at: Date;
        }> = await this.attachmentRepository.query(
            'SELECT status, generation::text AS generation, updated_at FROM attachment WHERE id = $1',
            [id]
        );
        if (rows.length === 0) {
            return null;
        }
        return {
            status: rows[0].status,
            generation: rows[0].generation,
            updatedAt: new Date(rows[0].updated_at),
        };
    }

    /** 정리 작업이 처리하지 못하고 쌓인 행 수. */
    async countBacklog(overdueMs: number, failingAttempts: number): Promise<ConsistencyBacklog> {
        const rows: Array<{
            stale_pending: number;
            overdue_deletion: number;
            failing_deletion: number;
        }> = await this.attachmentRepository.query(
            `SELECT
                 count(*) FILTER (
                     WHERE status = $1 AND expires_at <= now() - ${ms('$3')}
                 )::int AS stale_pending,
                 count(*) FILTER (
                     WHERE status = $2
                       AND COALESCE(next_delete_at, updated_at) <= now() - ${ms('$3')}
                 )::int AS overdue_deletion,
                 count(*) FILTER (
                     WHERE status = $2 AND delete_attempts >= $4
                 )::int AS failing_deletion
               FROM attachment
              WHERE status IN ($1, $2)`,
            [AttachmentStatus.PENDING, AttachmentStatus.DELETE_PENDING, overdueMs, failingAttempts]
        );
        return {
            stalePending: rows[0]?.stale_pending ?? 0,
            overdueDeletion: rows[0]?.overdue_deletion ?? 0,
            failingDeletion: rows[0]?.failing_deletion ?? 0,
        };
    }
}

/** postgres 드라이버는 UPDATE ... RETURNING 결과를 [rows, affected]로 돌려준다. */
function rowsOf<T>(result: unknown): T[] {
    if (Array.isArray(result) && Array.isArray(result[0])) {
        return result[0] as T[];
    }
    return Array.isArray(result) ? (result as T[]) : [];
}

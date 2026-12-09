import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import { ATTACHMENT_TICKET_GRACE_MS } from '../../domain/attachment-policy';

/**
 * 첨부(alias `a`)를 AI가 지금 쓰고 있는지 (FO-190). 둘 중 하나면 사용 중이다.
 * 1. 티켓만 발급됨: 연결은 있는데 AI 요청 기록이 아직 없고, 티켓 만료 + 여유 시간이 지나지 않았다.
 * 2. AI 요청 진행 중: running이고 lease가 유효하거나 NULL이다(경험정리 활동 상태 판정과 같다).
 * 잠금을 기다린 시간이 빠지지 않도록 clock_timestamp()로 비교한다.
 */
const IN_USE_SQL = `EXISTS (
    SELECT 1
      FROM experience_request_attachment l
      LEFT JOIN ai_experience_request r
        ON r.user_id = l.user_id AND r.request_id = l.request_id
     WHERE l.attachment_id = a.id
       AND (
            (r.request_id IS NULL
             AND l.ticket_expires_at > clock_timestamp() - interval '${ATTACHMENT_TICKET_GRACE_MS} milliseconds')
         OR (r.status = 'running'
             AND (r.lease_expires_at IS NULL OR r.lease_expires_at > clock_timestamp()))
       )
)`;

/** 첨부(alias `a`)를 실제로 AI에 보낸 적이 있는지. 연결된 AI 요청 기록이 하나라도 있으면 보낸 파일이다. */
const SENT_SQL = `EXISTS (
    SELECT 1
      FROM experience_request_attachment l
      JOIN ai_experience_request r
        ON r.user_id = l.user_id AND r.request_id = l.request_id
     WHERE l.attachment_id = a.id
)`;

/** 목록 조회 한 행. created_at은 cursor에 쓰도록 DB 정밀도(마이크로초) 그대로 문자열로도 받는다. */
export type AttachmentListRow = {
    attachment: Attachment;
    cursorCreatedAt: string;
};

/** GCS 삭제 작업이 가져간 행 */
export type ClaimedDeletion = {
    id: string;
    objectKey: string;
    /** 가져간 시각(DB now()). GCS 삭제를 시작하기 전 시각이라 최종 삭제 판단의 기준으로 쓴다. */
    claimedAt: Date;
};

/** GCS 삭제 성공 뒤의 결과. RECHECK는 늦은 업로드에 대비해 한 번 더 지울 예정이라는 뜻이다. */
export type DeletionOutcome = 'DELETED' | 'RECHECK' | 'SKIPPED';

@Injectable()
export class AttachmentRepository {
    constructor(
        @InjectRepository(Attachment)
        private readonly attachmentRepository: Repository<Attachment>
    ) {}

    /**
     * 사용자 행을 잠그고 활성 여부를 돌려준다. 사용자가 없으면 false.
     *
     * 탈퇴는 사용자 비활성화와 첨부 삭제 예약을 한 트랜잭션에서 처리한다(FO-190).
     * 발급도 같은 사용자 행을 잠가, 탈퇴와 겹쳐도 탈퇴 뒤에 PENDING이 새로 생기지 않게 한다.
     * 사용자와 파일을 함께 잠글 때는 항상 사용자 → 파일 순서로 잠근다.
     * 트랜잭션 안에서 호출해야 한다.
     */
    async lockActiveUser(userId: number, timeoutMs = 3000): Promise<boolean> {
        await this.attachmentRepository.query(
            "SELECT set_config('lock_timeout', $1, true), set_config('statement_timeout', $1, true)",
            [String(timeoutMs)]
        );
        const rows: Array<{ is_active: boolean }> = await this.attachmentRepository.query(
            'SELECT is_active FROM users WHERE id = $1 FOR UPDATE',
            [userId]
        );
        return rows.length > 0 && rows[0].is_active === true;
    }

    countIssuedSince(userId: number, since: Date): Promise<number> {
        return this.attachmentRepository.count({
            where: { userId, createdAt: MoreThan(since) },
        });
    }

    countActivePending(userId: number, now: Date): Promise<number> {
        return this.attachmentRepository.count({
            where: { userId, status: AttachmentStatus.PENDING, expiresAt: MoreThan(now) },
        });
    }

    /**
     * 사용자의 첨부 행을 FOR UPDATE로 잠가 읽는다. 없거나 다른 사용자의 첨부면 null.
     * 트랜잭션 안에서 호출해야 한다. 사용자·요청과 함께 잠글 때는 첨부를 연결보다 먼저 잠근다.
     */
    async findByIdAndUserIdForUpdate(
        id: string,
        userId: number,
        timeoutMs = 3000
    ): Promise<Attachment | null> {
        await this.attachmentRepository.query(
            "SELECT set_config('lock_timeout', $1, true), set_config('statement_timeout', $1, true)",
            [String(timeoutMs)]
        );
        return this.attachmentRepository
            .createQueryBuilder('attachment')
            .setLock('pessimistic_write')
            .where('attachment.id = :id', { id })
            .andWhere('attachment.user_id = :userId', { userId })
            .getOne();
    }

    /**
     * 보관 기한(expires_at)이 지금 지났는지 DB의 실제 현재 시각으로 확인한다.
     * now()는 트랜잭션 시작 시각이라 잠금을 기다린 시간이 빠지므로 clock_timestamp()를 쓴다.
     * 행을 잠근 뒤에 호출해야 한다. expires_at이 NULL이면 false.
     */
    async isExpiredNow(id: string): Promise<boolean> {
        const rows: Array<{ expired: boolean }> = await this.attachmentRepository.query(
            'SELECT (expires_at IS NOT NULL AND expires_at <= clock_timestamp()) AS expired FROM attachment WHERE id = $1',
            [id]
        );
        return rows[0]?.expired === true;
    }

    /** AI가 읽은 첨부를 자동 삭제 대상에서 뺀다(expires_at = NULL). 잠근 READY 행에만 호출한다. */
    async clearExpiry(id: string): Promise<void> {
        await this.attachmentRepository.update({ id }, { expiresAt: null });
    }

    findByIdAndUserId(id: string, userId: number): Promise<Attachment | null> {
        return this.attachmentRepository.findOne({ where: { id, userId } });
    }

    save(entity: Attachment): Promise<Attachment> {
        return this.attachmentRepository.save(entity);
    }

    /**
     * 아직 PENDING이고 업로드 기한이 지나지 않았을 때만 READY로 바꾸고 새 보관 기한을 돌려준다.
     * 바뀌지 않았으면 null을 돌려준다. 동시에 호출되거나 만료 처리와 겹쳐도 한 번만 바뀐다.
     *
     * GCS 확인에 시간이 걸릴 수 있으므로 요청 시작 시각이 아니라 이 UPDATE를 실행하는
     * DB 시각으로 만료를 검사하고, 보관 기한도 같은 시각부터 계산한다.
     */
    async markReady(id: string, generation: string, ttlMs: number): Promise<Date | null> {
        const result: unknown = await this.attachmentRepository.query(
            `UPDATE attachment
                SET status = $3,
                    generation = $2,
                    expires_at = now() + make_interval(secs => $4::double precision / 1000),
                    updated_at = now()
              WHERE id = $1
                AND status = $5
                AND expires_at > now()
          RETURNING expires_at`,
            [id, generation, AttachmentStatus.READY, ttlMs, AttachmentStatus.PENDING]
        );
        // postgres 드라이버는 UPDATE ... RETURNING 결과를 [rows, affected]로 돌려준다.
        const rows = (Array.isArray(result) && Array.isArray(result[0]) ? result[0] : []) as Array<{
            expires_at: Date;
        }>;
        return rows.length > 0 ? new Date(rows[0].expires_at) : null;
    }

    /** 검증에 실패한 PENDING 파일을 삭제 대상으로 바꾼다. 바뀐 행 수를 돌려준다. */
    async markPendingForDeletion(id: string, now: Date): Promise<number> {
        const result = await this.attachmentRepository
            .createQueryBuilder()
            .update(Attachment)
            .set({ status: AttachmentStatus.DELETE_PENDING, expiresAt: null, nextDeleteAt: now })
            .where('id = :id', { id })
            .andWhere('status = :status', { status: AttachmentStatus.PENDING })
            .execute();
        return result.affected ?? 0;
    }

    /**
     * 사용자의 READY 파일을 최신순으로 읽는다. 보관 기한이 지나 정리를 기다리는 파일은 뺀다.
     * `cursor`는 이전 페이지 마지막 행의 (created_at 문자열, id)다. limit + 1개까지 읽는다.
     */
    async findReadyPage(
        userId: number,
        cursor: { createdAt: string; id: string } | null,
        limit: number
    ): Promise<AttachmentListRow[]> {
        const params: unknown[] = [userId, AttachmentStatus.READY, limit + 1];
        let cursorSql = '';
        if (cursor) {
            params.push(cursor.createdAt, cursor.id);
            cursorSql = 'AND (a.created_at, a.id) < ($4::timestamptz, $5::uuid)';
        }
        const rows: Array<{
            id: string;
            user_id: number;
            filename: string;
            content_type: string;
            size_bytes: number;
            status: AttachmentStatus;
            expires_at: Date | null;
            created_at: Date;
            cursor_created_at: string;
        }> = await this.attachmentRepository.query(
            `SELECT a.id, a.user_id, a.filename, a.content_type, a.size_bytes, a.status,
                    a.expires_at, a.created_at, a.created_at::text AS cursor_created_at
               FROM attachment a
              WHERE a.user_id = $1
                AND a.status = $2
                AND (a.expires_at IS NULL OR a.expires_at > now())
                ${cursorSql}
              ORDER BY a.created_at DESC, a.id DESC
              LIMIT $3`,
            params
        );
        return rows.map((row) => ({
            attachment: Object.assign(new Attachment(), {
                id: row.id,
                userId: row.user_id,
                filename: row.filename,
                contentType: row.content_type,
                sizeBytes: row.size_bytes,
                status: row.status,
                expiresAt: row.expires_at,
                createdAt: row.created_at,
            }),
            cursorCreatedAt: row.cursor_created_at,
        }));
    }

    /**
     * AI가 지금 이 첨부를 쓰고 있는지 확인한다.
     * 첨부 행을 잠근 뒤 별도 문장으로 호출해야 잠그기 전에 커밋된 티켓 연결까지 본다.
     */
    async isInUse(id: string): Promise<boolean> {
        const rows: Array<{ in_use: boolean }> = await this.attachmentRepository.query(
            `SELECT ${IN_USE_SQL} AS in_use FROM attachment a WHERE a.id = $1`,
            [id]
        );
        return rows[0]?.in_use === true;
    }

    /** 잠근 PENDING·READY 행을 삭제 대상으로 바꾼다. 바뀐 행 수를 돌려준다. */
    async markForDeletion(id: string): Promise<number> {
        const result = await this.attachmentRepository
            .createQueryBuilder()
            .update(Attachment)
            .set({
                status: AttachmentStatus.DELETE_PENDING,
                expiresAt: null,
                nextDeleteAt: () => 'now()',
                deleteAttempts: 0,
            })
            .where('id = :id', { id })
            .andWhere('status IN (:...statuses)', {
                statuses: [AttachmentStatus.PENDING, AttachmentStatus.READY],
            })
            .execute();
        return result.affected ?? 0;
    }

    /**
     * 탈퇴: 사용자의 PENDING·READY 파일을 모두 삭제 대상으로 바꾼다. 사용 중이어도 바꾼다.
     * 사용자 행을 잠근(비활성화한) 같은 트랜잭션에서 호출한다(잠금 순서: 사용자 → 첨부).
     */
    async markAllForDeletionByUserId(userId: number): Promise<number> {
        const result = await this.attachmentRepository
            .createQueryBuilder()
            .update(Attachment)
            .set({
                status: AttachmentStatus.DELETE_PENDING,
                expiresAt: null,
                nextDeleteAt: () => 'now()',
                deleteAttempts: 0,
            })
            .where('user_id = :userId', { userId })
            .andWhere('status IN (:...statuses)', {
                statuses: [AttachmentStatus.PENDING, AttachmentStatus.READY],
            })
            .execute();
        return result.affected ?? 0;
    }

    /**
     * 업로드 기한이 지난 PENDING을 삭제 대상으로 바꾼다. 바뀐 행 수를 돌려준다.
     * complete의 READY 전환은 기한 안에서만 되므로 기한이 지난 PENDING은 다시 READY가 되지 않는다.
     */
    async expirePending(limit: number): Promise<number> {
        const rows = rowsOf<{ id: string }>(
            await this.attachmentRepository.query(
                `UPDATE attachment
                    SET status = $1, expires_at = NULL, next_delete_at = now(),
                        delete_attempts = 0, updated_at = now()
                  WHERE id IN (
                        SELECT id FROM attachment
                         WHERE status = $2 AND expires_at <= now()
                         ORDER BY expires_at
                         LIMIT $3
                           FOR UPDATE SKIP LOCKED)
                RETURNING id`,
                [AttachmentStatus.DELETE_PENDING, AttachmentStatus.PENDING, limit]
            )
        );
        return rows.length;
    }

    /**
     * 보관 기한이 지난 READY 행을 잠그고 id를 돌려준다. 다른 트랜잭션이 잠근 행은 건너뛴다.
     * 트랜잭션 안에서 호출하고, 이어서 settleExpiredReady로 처리한다.
     *
     * 사용 중인 행은 고르지 않는다. 고르면 만료 시각이 이른 사용 중 파일이 매번 배치를 채워
     * 뒤에 있는 미전송 파일이 정리되지 않는다(lease가 NULL인 running 요청이 남으면 오래 이어진다).
     * 고른 뒤 사용 중으로 바뀌는 경우는 settleExpiredReady가 다시 확인한다.
     */
    async lockExpiredReady(limit: number): Promise<string[]> {
        const rows: Array<{ id: string }> = await this.attachmentRepository.query(
            `SELECT a.id FROM attachment a
              WHERE a.status = $1 AND a.expires_at <= now()
                AND NOT ${IN_USE_SQL}
              ORDER BY a.expires_at
              LIMIT $2
                FOR UPDATE OF a SKIP LOCKED`,
            [AttachmentStatus.READY, limit]
        );
        return rows.map((row) => row.id);
    }

    /**
     * 잠근 만료 READY 행을 처리한다. 잠근 뒤의 새 문장이라 잠그기 전에 커밋된 티켓 연결까지 본다.
     * - 사용 중: 그대로 둔다(다음 실행에서 다시 본다).
     * - AI에 보낸 파일: 보관한다(expires_at = NULL).
     * - 그 외: 삭제 대상으로 바꾼다.
     */
    async settleExpiredReady(ids: string[]): Promise<{ deleted: number; retained: number }> {
        if (ids.length === 0) {
            return { deleted: 0, retained: 0 };
        }
        const retained = rowsOf<{ id: string }>(
            await this.attachmentRepository.query(
                `UPDATE attachment a
                    SET expires_at = NULL, updated_at = now()
                  WHERE a.id = ANY($1::uuid[])
                    AND a.status = $2 AND a.expires_at IS NOT NULL
                    AND NOT ${IN_USE_SQL}
                    AND ${SENT_SQL}
                RETURNING a.id`,
                [ids, AttachmentStatus.READY]
            )
        );
        const deleted = rowsOf<{ id: string }>(
            await this.attachmentRepository.query(
                `UPDATE attachment a
                    SET status = $3, expires_at = NULL, next_delete_at = now(),
                        delete_attempts = 0, updated_at = now()
                  WHERE a.id = ANY($1::uuid[])
                    AND a.status = $2 AND a.expires_at IS NOT NULL
                    AND NOT ${IN_USE_SQL}
                    AND NOT ${SENT_SQL}
                RETURNING a.id`,
                [ids, AttachmentStatus.READY, AttachmentStatus.DELETE_PENDING]
            )
        );
        return { deleted: deleted.length, retained: retained.length };
    }

    /**
     * 삭제할 차례가 된 DELETE_PENDING 행을 가져간다. 가져간 행은 next_delete_at을 `claimMs`만큼 미뤄
     * 작업이 결과를 기록하지 못하고 멈춰도 그 뒤에 다시 가져가게 한다. 이 문장은 바로 커밋된다.
     */
    async claimForGcsDelete(limit: number, claimMs: number): Promise<ClaimedDeletion[]> {
        const rows = rowsOf<{ id: string; object_key: string; claimed_at: Date }>(
            await this.attachmentRepository.query(
                `UPDATE attachment
                    SET next_delete_at = now() + make_interval(secs => $3::double precision / 1000),
                        updated_at = now()
                  WHERE id IN (
                        SELECT id FROM attachment
                         WHERE status = $1
                           AND (next_delete_at IS NULL OR next_delete_at <= now())
                         ORDER BY next_delete_at NULLS FIRST
                         LIMIT $2
                           FOR UPDATE SKIP LOCKED)
                RETURNING id, object_key, now() AS claimed_at`,
                [AttachmentStatus.DELETE_PENDING, limit, claimMs]
            )
        );
        return rows.map((row) => ({
            id: row.id,
            objectKey: row.object_key,
            claimedAt: new Date(row.claimed_at),
        }));
    }

    /**
     * GCS에서 지운 뒤 기록한다.
     * 늦은 업로드 대기 종료 시각(T = upload_url_expires_at + `lateUploadWindowMs`) 뒤에 시작한 삭제면
     * DELETED로 바꾸고 파일명을 비운다. 아니면 T에 한 번 더 지우도록 미룬다.
     *
     * 판단 기준은 기록 시각이 아니라 `claimedAt`(가져간 시각, GCS 삭제 시작 전)이다. T 전에 삭제를 시작하고
     * T 뒤에 기록하면, 그사이 늦은 PUT으로 다시 생긴 객체가 DELETED로 확정돼 남을 수 있기 때문이다.
     * upload_url_expires_at은 앱 시계, claimedAt은 DB 시계지만 차이는 대기 시간(10분)보다 훨씬 작다.
     */
    async recordGcsDeleted(
        id: string,
        claimedAt: Date,
        lateUploadWindowMs: number
    ): Promise<DeletionOutcome> {
        const rows = rowsOf<{ status: AttachmentStatus }>(
            await this.attachmentRepository.query(
                `UPDATE attachment
                    SET status = CASE WHEN $5::timestamptz >= upload_url_expires_at + w.span THEN $2 ELSE status END,
                        filename = CASE WHEN $5::timestamptz >= upload_url_expires_at + w.span THEN NULL ELSE filename END,
                        next_delete_at = CASE WHEN $5::timestamptz >= upload_url_expires_at + w.span
                                              THEN NULL ELSE upload_url_expires_at + w.span END,
                        updated_at = now()
                   FROM (SELECT make_interval(secs => $4::double precision / 1000) AS span) w
                  WHERE id = $1 AND status = $3
                RETURNING status`,
                [
                    id,
                    AttachmentStatus.DELETED,
                    AttachmentStatus.DELETE_PENDING,
                    lateUploadWindowMs,
                    claimedAt,
                ]
            )
        );
        if (rows.length === 0) {
            return 'SKIPPED';
        }
        return rows[0].status === AttachmentStatus.DELETED ? 'DELETED' : 'RECHECK';
    }

    /** GCS 삭제 실패를 기록하고 2^실패횟수 × baseMs(최대 maxMs) 뒤에 다시 시도하게 한다. 실패 횟수를 돌려준다. */
    async recordGcsDeleteFailed(id: string, baseMs: number, maxMs: number): Promise<number | null> {
        const rows = rowsOf<{ delete_attempts: number }>(
            await this.attachmentRepository.query(
                `UPDATE attachment
                    SET delete_attempts = delete_attempts + 1,
                        next_delete_at = now() + make_interval(secs => LEAST(
                            $3::double precision,
                            $2::double precision * power(2, LEAST(delete_attempts + 1, 20))
                        ) / 1000),
                        updated_at = now()
                  WHERE id = $1 AND status = $4
                RETURNING delete_attempts`,
                [id, baseMs, maxMs, AttachmentStatus.DELETE_PENDING]
            )
        );
        return rows[0]?.delete_attempts ?? null;
    }
}

/** postgres 드라이버는 UPDATE ... RETURNING 결과를 [rows, affected]로 돌려준다. */
function rowsOf<T>(result: unknown): T[] {
    if (Array.isArray(result) && Array.isArray(result[0])) {
        return result[0] as T[];
    }
    return Array.isArray(result) ? (result as T[]) : [];
}

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';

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
}

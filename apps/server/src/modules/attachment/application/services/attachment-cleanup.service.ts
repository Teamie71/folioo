import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { Transactional } from 'typeorm-transactional';
import { ObjectStoragePort } from 'src/common/ports/object-storage.port';
import {
    AttachmentRepository,
    ClaimedDeletion,
} from '../../infrastructure/repositories/attachment.repository';
import {
    ATTACHMENT_DELETE_ALERT_ATTEMPTS,
    ATTACHMENT_DELETE_BATCH_SIZE,
    ATTACHMENT_DELETE_CLAIM_MS,
    ATTACHMENT_DELETE_RETRY_BASE_MS,
    ATTACHMENT_DELETE_RETRY_MAX_MS,
    ATTACHMENT_EXPIRE_BATCH_SIZE,
    ATTACHMENT_LATE_UPLOAD_WINDOW_MS,
} from '../../domain/attachment-policy';

const CLEANUP_INTERVAL_MS = 60_000;

/**
 * 첨부 정리 작업 (FO-190). 1분마다 두 작업을 돌린다.
 *
 * 1. 만료 처리(DB만): 업로드 기한이 지난 PENDING, 보관 기한이 지난 READY를 처리한다.
 *    READY는 사용 중이면 건너뛰고, AI에 보낸 파일이면 보관하고, 그 외에는 삭제 대상으로 바꾼다.
 * 2. GCS 삭제: DELETE_PENDING을 가져가 GCS에서 지우고 DELETED로 바꾼다. 실패하면 늦춰서 다시 시도한다.
 *
 * 서버가 여러 대여도 FOR UPDATE SKIP LOCKED와 next_delete_at 선점으로 같은 행을 동시에 처리하지 않는다.
 * GCS를 호출하는 동안에는 DB 트랜잭션을 열어 두지 않는다.
 * 같은 서버에서 이전 실행이 끝나지 않았으면 이번 실행은 건너뛴다.
 */
@Injectable()
export class AttachmentCleanupService {
    private readonly logger = new Logger(AttachmentCleanupService.name);
    private expiring = false;
    private deleting = false;

    constructor(
        private readonly attachmentRepository: AttachmentRepository,
        private readonly objectStorage: ObjectStoragePort,
        private readonly configService: ConfigService
    ) {}

    @Interval(CLEANUP_INTERVAL_MS)
    async runExpiry(): Promise<void> {
        if (this.expiring) return;
        this.expiring = true;
        try {
            await this.expireOnce();
        } catch (error) {
            this.logger.error(
                '첨부 만료 처리 실패',
                error instanceof Error ? error.stack : undefined
            );
        } finally {
            this.expiring = false;
        }
    }

    @Interval(CLEANUP_INTERVAL_MS)
    async runGcsDeletion(): Promise<void> {
        if (this.deleting) return;
        // 버킷이 없는 환경(로컬·업로드를 끈 환경)에서는 지울 원본도 없다.
        if (!this.configService.get<string>('ATTACHMENT_BUCKET')) return;
        this.deleting = true;
        try {
            await this.deleteOnce();
        } catch (error) {
            this.logger.error(
                '첨부 GCS 삭제 작업 실패',
                error instanceof Error ? error.stack : undefined
            );
        } finally {
            this.deleting = false;
        }
    }

    /** 만료 처리를 한 번 돌린다. 처리한 개수를 돌려준다. */
    async expireOnce(): Promise<{ pending: number; deleted: number; retained: number }> {
        const pending = await this.attachmentRepository.expirePending(ATTACHMENT_EXPIRE_BATCH_SIZE);
        const { deleted, retained } = await this.settleExpiredReady();
        if (pending + deleted + retained > 0) {
            this.logger.log(
                `첨부 만료 처리: PENDING→삭제 ${pending}, READY→삭제 ${deleted}, READY 보관 ${retained}`
            );
        }
        return { pending, deleted, retained };
    }

    /**
     * GCS 삭제를 한 번 돌린다. 결과별 개수를 돌려준다.
     *
     * 파일마다 따로 처리한다. 한 파일의 GCS 삭제나 결과 기록이 실패해도 나머지 파일은 계속 지운다.
     * 결과를 기록하지 못한 파일(`unrecorded`)은 선점(next_delete_at)이 끝나면 다시 가져간다.
     */
    async deleteOnce(): Promise<{
        deleted: number;
        rechecking: number;
        failed: number;
        unrecorded: number;
    }> {
        const claimed = await this.attachmentRepository.claimForGcsDelete(
            ATTACHMENT_DELETE_BATCH_SIZE,
            ATTACHMENT_DELETE_CLAIM_MS
        );
        const result = { deleted: 0, rechecking: 0, failed: 0, unrecorded: 0 };
        for (const item of claimed) {
            try {
                const outcome = await this.deleteItem(item);
                if (outcome === 'DELETED') result.deleted += 1;
                if (outcome === 'RECHECK') result.rechecking += 1;
                if (outcome === 'FAILED') result.failed += 1;
            } catch (error) {
                result.unrecorded += 1;
                this.logger.error(
                    `첨부 GCS 삭제 결과 기록 실패 (attachmentId=${item.id})`,
                    error instanceof Error ? error.stack : undefined
                );
            }
        }
        if (claimed.length > 0) {
            this.logger.log(
                `첨부 GCS 삭제: 완료 ${result.deleted}, 재확인 예정 ${result.rechecking}, ` +
                    `실패 ${result.failed}, 기록 실패 ${result.unrecorded}`
            );
        }
        return result;
    }

    /** 한 파일을 GCS에서 지우고 결과를 기록한다. 결과 기록이 실패하면 예외를 던진다. */
    private async deleteItem(
        item: ClaimedDeletion
    ): Promise<'DELETED' | 'RECHECK' | 'SKIPPED' | 'FAILED'> {
        try {
            await this.objectStorage.deleteObject(item.objectKey);
        } catch (error) {
            await this.recordFailure(item.id, error);
            return 'FAILED';
        }
        return this.attachmentRepository.recordGcsDeleted(
            item.id,
            item.claimedAt,
            ATTACHMENT_LATE_UPLOAD_WINDOW_MS
        );
    }

    @Transactional()
    private async settleExpiredReady(): Promise<{ deleted: number; retained: number }> {
        const ids = await this.attachmentRepository.lockExpiredReady(ATTACHMENT_EXPIRE_BATCH_SIZE);
        return this.attachmentRepository.settleExpiredReady(ids);
    }

    private async recordFailure(id: string, error: unknown): Promise<void> {
        const attempts = await this.attachmentRepository.recordGcsDeleteFailed(
            id,
            ATTACHMENT_DELETE_RETRY_BASE_MS,
            ATTACHMENT_DELETE_RETRY_MAX_MS
        );
        const message = `첨부 GCS 삭제 실패 (attachmentId=${id}, attempts=${attempts ?? '-'})`;
        const stack = error instanceof Error ? error.stack : undefined;
        if (attempts !== null && attempts >= ATTACHMENT_DELETE_ALERT_ATTEMPTS) {
            this.logger.error(message, stack);
        } else {
            this.logger.warn(message);
        }
    }
}

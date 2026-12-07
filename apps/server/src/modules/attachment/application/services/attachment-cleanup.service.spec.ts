jest.mock('typeorm-transactional', () => ({ Transactional: () => () => undefined }));
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ObjectStoragePort } from 'src/common/ports/object-storage.port';
import { AttachmentCleanupService } from './attachment-cleanup.service';
import { AttachmentRepository } from '../../infrastructure/repositories/attachment.repository';
import {
    ATTACHMENT_DELETE_ALERT_ATTEMPTS,
    ATTACHMENT_DELETE_BATCH_SIZE,
    ATTACHMENT_DELETE_CLAIM_MS,
    ATTACHMENT_DELETE_RETRY_BASE_MS,
    ATTACHMENT_DELETE_RETRY_MAX_MS,
    ATTACHMENT_EXPIRE_BATCH_SIZE,
    ATTACHMENT_LATE_UPLOAD_WINDOW_MS,
} from '../../domain/attachment-policy';

const CLAIMED_AT = new Date('2026-12-08T00:00:00.000Z');

describe('AttachmentCleanupService (FO-190)', () => {
    const repository = {
        expirePending: jest.fn(),
        lockExpiredReady: jest.fn(),
        settleExpiredReady: jest.fn(),
        claimForGcsDelete: jest.fn(),
        recordGcsDeleted: jest.fn(),
        recordGcsDeleteFailed: jest.fn(),
    };
    const storage = { deleteObject: jest.fn() };
    const create = (config: Record<string, string> = { ATTACHMENT_BUCKET: 'bucket' }) =>
        new AttachmentCleanupService(
            repository as unknown as AttachmentRepository,
            storage as unknown as ObjectStoragePort,
            new ConfigService(config)
        );
    let errorLog: jest.SpyInstance;
    let warnLog: jest.SpyInstance;

    beforeEach(() => {
        jest.resetAllMocks();
        errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        warnLog = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    afterAll(() => jest.restoreAllMocks());

    describe('만료 처리', () => {
        it('PENDING 만료와 잠근 READY 처리를 함께 돌린다', async () => {
            repository.expirePending.mockResolvedValue(2);
            repository.lockExpiredReady.mockResolvedValue(['a', 'b', 'c']);
            repository.settleExpiredReady.mockResolvedValue({ deleted: 1, retained: 1 });

            await expect(create().expireOnce()).resolves.toEqual({
                pending: 2,
                deleted: 1,
                retained: 1,
            });
            expect(repository.expirePending).toHaveBeenCalledWith(ATTACHMENT_EXPIRE_BATCH_SIZE);
            expect(repository.lockExpiredReady).toHaveBeenCalledWith(ATTACHMENT_EXPIRE_BATCH_SIZE);
            expect(repository.settleExpiredReady).toHaveBeenCalledWith(['a', 'b', 'c']);
        });

        it('버킷이 없어도 만료 처리는 돈다(DB만 바꾼다)', async () => {
            repository.expirePending.mockResolvedValue(0);
            repository.lockExpiredReady.mockResolvedValue([]);
            repository.settleExpiredReady.mockResolvedValue({ deleted: 0, retained: 0 });
            await create({}).runExpiry();
            expect(repository.expirePending).toHaveBeenCalled();
        });

        it('실패해도 예외를 밖으로 던지지 않고 다음 실행을 막지 않는다', async () => {
            repository.expirePending.mockRejectedValueOnce(new Error('db down'));
            const service = create();
            await expect(service.runExpiry()).resolves.toBeUndefined();
            expect(errorLog).toHaveBeenCalled();

            repository.expirePending.mockResolvedValue(0);
            repository.lockExpiredReady.mockResolvedValue([]);
            repository.settleExpiredReady.mockResolvedValue({ deleted: 0, retained: 0 });
            await service.runExpiry();
            expect(repository.expirePending).toHaveBeenCalledTimes(2);
        });

        it('이전 실행이 끝나지 않았으면 건너뛴다', async () => {
            let release!: () => void;
            repository.expirePending.mockReturnValue(
                new Promise<number>((resolve) => (release = () => resolve(0)))
            );
            repository.lockExpiredReady.mockResolvedValue([]);
            repository.settleExpiredReady.mockResolvedValue({ deleted: 0, retained: 0 });
            const service = create();
            const first = service.runExpiry();
            await service.runExpiry();
            release();
            await first;
            expect(repository.expirePending).toHaveBeenCalledTimes(1);
        });
    });

    describe('GCS 삭제', () => {
        it('버킷이 없으면 가져가지 않는다', async () => {
            await create({}).runGcsDeletion();
            expect(repository.claimForGcsDelete).not.toHaveBeenCalled();
        });

        it('가져간 행을 지우고 결과를 기록한다', async () => {
            repository.claimForGcsDelete.mockResolvedValue([
                { id: 'a', objectKey: 'attachments/a', claimedAt: CLAIMED_AT },
                { id: 'b', objectKey: 'attachments/b', claimedAt: CLAIMED_AT },
            ]);
            storage.deleteObject.mockResolvedValue(undefined);
            repository.recordGcsDeleted
                .mockResolvedValueOnce('DELETED')
                .mockResolvedValueOnce('RECHECK');

            await expect(create().deleteOnce()).resolves.toEqual({
                deleted: 1,
                rechecking: 1,
                failed: 0,
                unrecorded: 0,
            });
            expect(repository.claimForGcsDelete).toHaveBeenCalledWith(
                ATTACHMENT_DELETE_BATCH_SIZE,
                ATTACHMENT_DELETE_CLAIM_MS
            );
            expect(storage.deleteObject.mock.calls).toEqual([['attachments/a'], ['attachments/b']]);
            expect(repository.recordGcsDeleted).toHaveBeenCalledWith(
                'a',
                CLAIMED_AT,
                ATTACHMENT_LATE_UPLOAD_WINDOW_MS
            );
        });

        it('한 건이 실패해도 나머지는 계속 지우고 실패는 재시도로 기록한다', async () => {
            repository.claimForGcsDelete.mockResolvedValue([
                { id: 'a', objectKey: 'attachments/a', claimedAt: CLAIMED_AT },
                { id: 'b', objectKey: 'attachments/b', claimedAt: CLAIMED_AT },
            ]);
            storage.deleteObject
                .mockRejectedValueOnce(new Error('503'))
                .mockResolvedValueOnce(undefined);
            repository.recordGcsDeleteFailed.mockResolvedValue(1);
            repository.recordGcsDeleted.mockResolvedValue('DELETED');

            await expect(create().deleteOnce()).resolves.toEqual({
                deleted: 1,
                rechecking: 0,
                failed: 1,
                unrecorded: 0,
            });
            expect(repository.recordGcsDeleteFailed).toHaveBeenCalledWith(
                'a',
                ATTACHMENT_DELETE_RETRY_BASE_MS,
                ATTACHMENT_DELETE_RETRY_MAX_MS
            );
            expect(repository.recordGcsDeleted).toHaveBeenCalledTimes(1);
            expect(warnLog).toHaveBeenCalled();
            expect(errorLog).not.toHaveBeenCalled();
        });

        it.each([
            ['삭제 성공 기록', 'recordGcsDeleted'],
            ['삭제 실패 기록', 'recordGcsDeleteFailed'],
        ] as const)('%s이 실패해도 다음 파일을 계속 지운다', async (_label, failing) => {
            repository.claimForGcsDelete.mockResolvedValue([
                { id: 'a', objectKey: 'attachments/a', claimedAt: CLAIMED_AT },
                { id: 'b', objectKey: 'attachments/b', claimedAt: CLAIMED_AT },
            ]);
            if (failing === 'recordGcsDeleted') {
                storage.deleteObject.mockResolvedValue(undefined);
                repository.recordGcsDeleted
                    .mockRejectedValueOnce(new Error('connection reset'))
                    .mockResolvedValueOnce('DELETED');
            } else {
                storage.deleteObject
                    .mockRejectedValueOnce(new Error('503'))
                    .mockResolvedValueOnce(undefined);
                repository.recordGcsDeleteFailed.mockRejectedValue(new Error('connection reset'));
                repository.recordGcsDeleted.mockResolvedValue('DELETED');
            }

            await expect(create().deleteOnce()).resolves.toEqual({
                deleted: 1,
                rechecking: 0,
                failed: 0,
                unrecorded: 1,
            });
            expect(storage.deleteObject.mock.calls).toEqual([['attachments/a'], ['attachments/b']]);
            expect(errorLog).toHaveBeenCalledWith(
                expect.stringContaining('attachmentId=a'),
                expect.anything()
            );
        });

        it('연속 실패가 기준 횟수 이상이면 error 로그를 남긴다', async () => {
            repository.claimForGcsDelete.mockResolvedValue([
                { id: 'a', objectKey: 'attachments/a', claimedAt: CLAIMED_AT },
            ]);
            storage.deleteObject.mockRejectedValue(new Error('403'));
            repository.recordGcsDeleteFailed.mockResolvedValue(ATTACHMENT_DELETE_ALERT_ATTEMPTS);

            await create().deleteOnce();
            expect(errorLog).toHaveBeenCalledWith(
                expect.stringContaining('attachmentId=a'),
                expect.anything()
            );
        });
    });
});

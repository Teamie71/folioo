jest.mock('typeorm-transactional', () => ({ Transactional: () => () => undefined }));
import { ConfigService } from '@nestjs/config';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { ObjectStoragePort } from 'src/common/ports/object-storage.port';
import { AttachmentService } from './attachment.service';
import {
    AttachmentListRow,
    AttachmentRepository,
} from '../../infrastructure/repositories/attachment.repository';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import {
    ATTACHMENT_LIST_DEFAULT_LIMIT,
    ATTACHMENT_LIST_MAX_LIMIT,
} from '../../domain/attachment-policy';

const ID = '7f1e2d3c-4b5a-4968-8776-655443322110';

function attachment(status: AttachmentStatus, id = ID): Attachment {
    return Object.assign(new Attachment(), {
        id,
        userId: 1,
        filename: 'a.pdf',
        contentType: 'application/pdf',
        sizeBytes: 10,
        status,
        expiresAt: null,
        createdAt: new Date('2026-12-07T03:00:00.000Z'),
    });
}

function row(index: number): AttachmentListRow {
    const id = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
    return {
        attachment: attachment(AttachmentStatus.READY, id),
        cursorCreatedAt: `2026-12-07 12:00:00.${String(index).padStart(6, '0')}+09`,
    };
}

describe('AttachmentService 목록·삭제 (FO-190)', () => {
    const repository = {
        findByIdAndUserIdForUpdate: jest.fn(),
        isInUse: jest.fn(),
        markForDeletion: jest.fn(),
        markAllForDeletionByUserId: jest.fn(),
        findReadyPage: jest.fn(),
    };
    const service = new AttachmentService(
        repository as unknown as AttachmentRepository,
        {} as ObjectStoragePort,
        new ConfigService({})
    );

    beforeEach(() => {
        jest.resetAllMocks();
    });

    const expectError = (promise: Promise<unknown>, code: ErrorCode) =>
        expect(promise).rejects.toEqual(new BusinessException(code));

    describe('deleteAttachment', () => {
        it('없거나 다른 사용자의 첨부면 404', async () => {
            repository.findByIdAndUserIdForUpdate.mockResolvedValue(null);
            await expectError(service.deleteAttachment(1, ID), ErrorCode.ATTACHMENT_NOT_FOUND);
            expect(repository.markForDeletion).not.toHaveBeenCalled();
        });

        it.each([AttachmentStatus.DELETE_PENDING, AttachmentStatus.DELETED])(
            '이미 %s이면 사용 중 확인 없이 성공한다',
            async (status) => {
                repository.findByIdAndUserIdForUpdate.mockResolvedValue(attachment(status));
                await expect(service.deleteAttachment(1, ID)).resolves.toBeUndefined();
                expect(repository.isInUse).not.toHaveBeenCalled();
                expect(repository.markForDeletion).not.toHaveBeenCalled();
            }
        );

        it('AI가 사용 중이면 409(ATTACHMENT_IN_USE)', async () => {
            repository.findByIdAndUserIdForUpdate.mockResolvedValue(
                attachment(AttachmentStatus.READY)
            );
            repository.isInUse.mockResolvedValue(true);
            await expectError(service.deleteAttachment(1, ID), ErrorCode.ATTACHMENT_IN_USE);
            expect(repository.markForDeletion).not.toHaveBeenCalled();
        });

        it.each([AttachmentStatus.PENDING, AttachmentStatus.READY])(
            '%s이고 사용 중이 아니면 삭제 대상으로 바꾼다',
            async (status) => {
                repository.findByIdAndUserIdForUpdate.mockResolvedValue(attachment(status));
                repository.isInUse.mockResolvedValue(false);
                repository.markForDeletion.mockResolvedValue(1);
                await service.deleteAttachment(1, ID);
                expect(repository.markForDeletion).toHaveBeenCalledWith(ID);
            }
        );

        it('대문자 id도 소문자로 맞춰 찾는다', async () => {
            repository.findByIdAndUserIdForUpdate.mockResolvedValue(null);
            await service.deleteAttachment(1, ID.toUpperCase()).catch(() => undefined);
            expect(repository.findByIdAndUserIdForUpdate).toHaveBeenCalledWith(ID, 1);
        });
    });

    describe('listReady', () => {
        it('limit + 1개를 읽어 다음 페이지가 있으면 마지막 행으로 cursor를 만든다', async () => {
            repository.findReadyPage.mockResolvedValue([row(1), row(2), row(3)]);
            const page = await service.listReady(1, { limit: 2 });

            expect(repository.findReadyPage).toHaveBeenCalledWith(1, null, 2);
            expect(page.items.map((item) => item.attachment_id)).toEqual([
                row(1).attachment.id,
                row(2).attachment.id,
            ]);
            expect(page.next_cursor).not.toBeNull();

            repository.findReadyPage.mockResolvedValue([]);
            await service.listReady(1, { limit: 2, cursor: page.next_cursor! });
            expect(repository.findReadyPage).toHaveBeenLastCalledWith(
                1,
                { createdAt: row(2).cursorCreatedAt, id: row(2).attachment.id },
                2
            );
        });

        it('마지막 페이지면 next_cursor가 null이다', async () => {
            repository.findReadyPage.mockResolvedValue([row(1)]);
            const page = await service.listReady(1, {});
            expect(repository.findReadyPage).toHaveBeenCalledWith(
                1,
                null,
                ATTACHMENT_LIST_DEFAULT_LIMIT
            );
            expect(page.next_cursor).toBeNull();
        });

        it('limit은 최대값으로 제한한다', async () => {
            repository.findReadyPage.mockResolvedValue([]);
            await service.listReady(1, { limit: 10_000 });
            expect(repository.findReadyPage).toHaveBeenCalledWith(
                1,
                null,
                ATTACHMENT_LIST_MAX_LIMIT
            );
        });

        it('목록 응답에 object_key·generation·URL을 담지 않는다', async () => {
            repository.findReadyPage.mockResolvedValue([row(1)]);
            const page = await service.listReady(1, {});
            expect(Object.keys(page.items[0]).sort()).toEqual(
                [
                    'attachment_id',
                    'content_type',
                    'created_at',
                    'expires_at',
                    'filename',
                    'size_bytes',
                    'status',
                ].sort()
            );
        });

        const encode = (value: unknown) =>
            Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');

        it.each([
            ['base64가 아닌 값', '!!!'],
            ['JSON이 아닌 값', Buffer.from('nope').toString('base64url')],
            ['배열이 아닌 값', encode({ a: 1 })],
            ['잘못된 시각', encode(['2026-13-01 00:00:00+09', ID])],
            ['넘어가는 날짜', encode(['2026-02-30 00:00:00+09', ID])],
            ['ISO 형식', encode(['2026-12-07T00:00:00Z', ID])],
            ['연도 0000', encode(['0000-01-01 00:00:00+00', ID])],
            ['오프셋 +16', encode(['2026-12-07 12:00:00+16', ID])],
            ['오프셋 -23:59', encode(['2026-12-07 12:00:00-23:59', ID])],
            ['잘못된 id', encode(['2026-12-07 12:00:00.1+09', 'not-a-uuid'])],
        ])('잘못된 cursor(%s)는 400', async (_label, cursor) => {
            await expectError(service.listReady(1, { cursor }), ErrorCode.BAD_REQUEST);
            expect(repository.findReadyPage).not.toHaveBeenCalled();
        });

        it.each([
            '2026-12-07 12:00:00+09',
            '2026-12-07 12:00:00.123456+05:30',
            '0001-01-01 00:00:00+00',
            '2026-12-07 12:00:00-15',
        ])('DB 문자열 형식 cursor(%s)는 받는다', async (createdAt) => {
            repository.findReadyPage.mockResolvedValue([]);
            await service.listReady(1, { cursor: encode([createdAt, ID]) });
            expect(repository.findReadyPage).toHaveBeenCalledWith(
                1,
                { createdAt, id: ID },
                ATTACHMENT_LIST_DEFAULT_LIMIT
            );
        });
    });

    it('탈퇴 처리는 사용자의 모든 PENDING·READY를 삭제 대상으로 바꾼다', async () => {
        repository.markAllForDeletionByUserId.mockResolvedValue(3);
        await expect(service.markAllForDeletionOnWithdrawal(1)).resolves.toBe(3);
        expect(repository.markAllForDeletionByUserId).toHaveBeenCalledWith(1);
    });
});

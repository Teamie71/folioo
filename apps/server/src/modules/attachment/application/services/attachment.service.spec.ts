jest.mock('typeorm-transactional', () => ({ Transactional: () => () => undefined }));
import { ConfigService } from '@nestjs/config';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import {
    ObjectStoragePort,
    SignedUpload,
    StoredObjectMetadata,
} from 'src/common/ports/object-storage.port';
import { AttachmentService } from './attachment.service';
import { AttachmentRepository } from '../../infrastructure/repositories/attachment.repository';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import {
    ATTACHMENT_ISSUE_LIMIT_PER_HOUR,
    ATTACHMENT_MAX_ACTIVE_PENDING,
    ATTACHMENT_MAX_SIZE_BYTES,
} from '../../domain/attachment-policy';

const PDF_HEAD = Buffer.from('%PDF-1.7\n', 'ascii');

/** 100MB 초과 거절 응답(400, ATTACHMENT4002, details.max_size_bytes)인지 확인한다. */
async function expectFileTooLarge(promise: Promise<unknown>): Promise<void> {
    const error = await promise.then(
        () => null,
        (e: unknown) => e
    );
    expect(error).toBeInstanceOf(BusinessException);
    const exception = error as BusinessException;
    expect(exception.getStatus()).toBe(400);
    expect(exception.getResponse()).toEqual({
        errorCode: 'ATTACHMENT4002',
        reason: '파일은 100MB 이하만 올릴 수 있습니다.',
        details: { max_size_bytes: 104_857_600 },
    });
}

class InMemoryAttachmentRepository {
    rows = new Map<string, Attachment>();
    activeUsers = new Set<number>([1, 2]);

    lockActiveUser(userId: number): Promise<boolean> {
        return Promise.resolve(this.activeUsers.has(userId));
    }

    countIssuedSince(userId: number, since: Date): Promise<number> {
        return Promise.resolve(
            [...this.rows.values()].filter(
                (row) => row.userId === userId && row.createdAt.getTime() > since.getTime()
            ).length
        );
    }

    countActivePending(userId: number, now: Date): Promise<number> {
        return Promise.resolve(
            [...this.rows.values()].filter(
                (row) =>
                    row.userId === userId &&
                    row.status === AttachmentStatus.PENDING &&
                    row.expiresAt !== null &&
                    row.expiresAt.getTime() > now.getTime()
            ).length
        );
    }

    findByIdAndUserId(id: string, userId: number): Promise<Attachment | null> {
        const row = this.rows.get(id);
        return Promise.resolve(row && row.userId === userId ? clone(row) : null);
    }

    save(entity: Attachment): Promise<Attachment> {
        entity.createdAt ??= this.now;
        entity.updatedAt = this.now;
        this.rows.set(entity.id, clone(entity));
        return Promise.resolve(entity);
    }

    /** 실제 저장소처럼 UPDATE 시점의 DB 시각(dbNow)으로 만료를 검사한다. */
    markReady(id: string, generation: string, ttlMs: number): Promise<Date | null> {
        const row = this.rows.get(id);
        const dbNow = this.dbNow ?? this.now;
        if (
            !row ||
            row.status !== AttachmentStatus.PENDING ||
            row.expiresAt === null ||
            row.expiresAt.getTime() <= dbNow.getTime()
        ) {
            return Promise.resolve(null);
        }
        row.status = AttachmentStatus.READY;
        row.generation = generation;
        row.expiresAt = new Date(dbNow.getTime() + ttlMs);
        return Promise.resolve(row.expiresAt);
    }

    markPendingForDeletion(id: string, now: Date): Promise<number> {
        const row = this.rows.get(id);
        if (!row || row.status !== AttachmentStatus.PENDING) {
            return Promise.resolve(0);
        }
        row.status = AttachmentStatus.DELETE_PENDING;
        row.expiresAt = null;
        row.nextDeleteAt = now;
        return Promise.resolve(1);
    }

    /** 테스트에서 save 시각(created_at)을 정한다. */
    now = new Date();
    /** markReady를 실행하는 DB 시각. 없으면 now를 쓴다. */
    dbNow: Date | null = null;
}

class FakeObjectStorage extends ObjectStoragePort {
    objects = new Map<string, { metadata: StoredObjectMetadata; data: Buffer }>();
    failSigning = false;
    lastUploadRequest: Parameters<ObjectStoragePort['createUploadUrl']>[0] | null = null;
    /** getMetadata 직후 실행되는 훅. 동시 호출·만료 처리 끼어들기를 흉내 낸다. */
    afterGetMetadata: (() => void) | null = null;

    createUploadUrl(
        params: Parameters<ObjectStoragePort['createUploadUrl']>[0]
    ): Promise<SignedUpload> {
        if (this.failSigning) {
            return Promise.reject(new Error('signBlob denied'));
        }
        this.lastUploadRequest = params;
        return Promise.resolve({
            url: `https://storage.example/${params.objectKey}?sig=secret`,
            headers: {
                'Content-Type': params.contentType,
                'x-goog-content-length-range': `${params.sizeBytes},${params.sizeBytes}`,
                'x-goog-if-generation-match': '0',
            },
        });
    }

    createDownloadUrl(): Promise<string> {
        return Promise.reject(new Error('발급·complete에서는 읽기 URL을 만들지 않는다'));
    }

    getMetadata(objectKey: string): Promise<StoredObjectMetadata | null> {
        const metadata = this.objects.get(objectKey)?.metadata ?? null;
        this.afterGetMetadata?.();
        return Promise.resolve(metadata);
    }

    readHead(objectKey: string, _generation: string, length: number): Promise<Buffer> {
        return Promise.resolve(this.objects.get(objectKey)!.data.subarray(0, length));
    }

    deleteObject(): Promise<void> {
        return Promise.reject(new Error('발급·complete에서는 원본을 지우지 않는다'));
    }
    listObjects(): Promise<never> {
        return Promise.reject(new Error('발급·complete에서는 목록을 읽지 않는다'));
    }

    put(objectKey: string, data: Buffer, contentType: string | null, sizeBytes = data.length) {
        this.objects.set(objectKey, {
            metadata: { generation: '1700000000000001', sizeBytes, contentType },
            data,
        });
    }
}

function clone(entity: Attachment): Attachment {
    return Object.assign(new Attachment(), entity);
}

function config(values: Record<string, string>): ConfigService {
    return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('AttachmentService', () => {
    const userId = 1;
    const now = new Date('2026-12-03T03:00:00.000Z');
    const minutes = (n: number) => new Date(now.getTime() + n * 60 * 1000);
    let repository: InMemoryAttachmentRepository;
    let storage: FakeObjectStorage;
    let service: AttachmentService;

    const pdf = { filename: '포트폴리오.pdf', contentType: 'application/pdf', sizeBytes: 9 };

    beforeEach(() => {
        repository = new InMemoryAttachmentRepository();
        repository.now = now;
        storage = new FakeObjectStorage();
        service = new AttachmentService(
            repository as unknown as AttachmentRepository,
            storage,
            config({ ATTACHMENT_UPLOAD_ENABLED: 'true' })
        );
    });

    const issueAndUpload = async (data: Buffer = PDF_HEAD) => {
        const issued = await service.issueUpload(userId, pdf, now);
        storage.put(`attachments/${issued.attachment_id}`, data, 'application/pdf');
        return issued;
    };

    describe('issueUpload', () => {
        it('PENDING으로 저장하고 신고한 크기로 서명한 PUT URL을 준다', async () => {
            const result = await service.issueUpload(userId, pdf, now);

            const row = repository.rows.get(result.attachment_id)!;
            expect(row).toMatchObject({
                userId,
                objectKey: `attachments/${result.attachment_id}`,
                filename: '포트폴리오.pdf',
                contentType: 'application/pdf',
                sizeBytes: 9,
                status: AttachmentStatus.PENDING,
                generation: null,
            });
            expect(row.uploadUrlExpiresAt).toEqual(minutes(5));
            expect(row.expiresAt).toEqual(minutes(15));
            expect(storage.lastUploadRequest).toEqual({
                objectKey: row.objectKey,
                contentType: 'application/pdf',
                sizeBytes: 9,
                expiresAt: minutes(5),
            });
            expect(result).toMatchObject({
                method: 'PUT',
                headers: { 'x-goog-content-length-range': '9,9' },
                upload_url_expires_at: minutes(5),
                complete_deadline: minutes(15),
            });
        });

        it('파일명이 경로에 들어가지 않는다', async () => {
            const result = await service.issueUpload(
                userId,
                { ...pdf, filename: '../../etc/이력서.pdf' },
                now
            );
            expect(repository.rows.get(result.attachment_id)!.objectKey).toBe(
                `attachments/${result.attachment_id}`
            );
        });

        it('MIME 파라미터와 대소문자를 정규화하고 확장자 대소문자를 무시한다', async () => {
            const result = await service.issueUpload(
                userId,
                { filename: 'NOTE.TXT', contentType: 'Text/Plain; charset=utf-8', sizeBytes: 3 },
                now
            );
            expect(repository.rows.get(result.attachment_id)!.contentType).toBe('text/plain');
        });

        it.each([
            ['허용하지 않는 형식', { filename: 'a.gif', contentType: 'image/gif', sizeBytes: 1 }],
            [
                'MIME과 확장자 불일치',
                { filename: 'a.png', contentType: 'application/pdf', sizeBytes: 1 },
            ],
            ['확장자 없음', { filename: 'pdf', contentType: 'application/pdf', sizeBytes: 1 }],
            [
                'MIME이 객체 기본 속성 이름',
                { filename: 'a.pdf', contentType: 'constructor', sizeBytes: 1 },
            ],
            ['MIME이 toString', { filename: 'a.pdf', contentType: 'toString', sizeBytes: 1 }],
            [
                'DOCX를 PPTX로 신고',
                {
                    filename: 'a.docx',
                    contentType:
                        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                    sizeBytes: 1,
                },
            ],
        ])('%s이면 거절한다', async (_label, params) => {
            await expect(service.issueUpload(userId, params, now)).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_UNSUPPORTED_TYPE)
            );
            expect(repository.rows.size).toBe(0);
        });

        it('NFC 정규화 뒤 255자를 넘는 파일명은 거절하고, 255자 파일명은 허용한다', async () => {
            // U+0344는 NFC에서 두 글자(U+0308 U+0301)가 된다. 131자 → 258자
            const grows = { ...pdf, filename: '̈́'.repeat(127) + '.pdf' };
            await expect(service.issueUpload(userId, grows, now)).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_UNSUPPORTED_TYPE)
            );
            expect(repository.rows.size).toBe(0);

            const longest = { ...pdf, filename: '가'.repeat(251) + '.pdf' };
            await expect(service.issueUpload(userId, longest, now)).resolves.toBeDefined();
        });

        it('파일당 최대 크기는 100MB(104,857,600바이트)다', () => {
            expect(ATTACHMENT_MAX_SIZE_BYTES).toBe(104_857_600);
        });

        it('정확히 100MB는 발급한다', async () => {
            const result = await service.issueUpload(
                userId,
                { ...pdf, sizeBytes: ATTACHMENT_MAX_SIZE_BYTES },
                now
            );
            expect(result.headers['x-goog-content-length-range']).toBe('104857600,104857600');
        });

        it.each([
            ['100MB + 1바이트', ATTACHMENT_MAX_SIZE_BYTES + 1],
            ['INT 컬럼 한계를 넘는 크기', 3 * 1024 * 1024 * 1024],
        ])('%s는 4002로 거절하고 PENDING을 만들지 않는다', async (_label, sizeBytes) => {
            await expectFileTooLarge(service.issueUpload(userId, { ...pdf, sizeBytes }, now));
            expect(repository.rows.size).toBe(0);
            expect(storage.lastUploadRequest).toBeNull();
        });

        it('md 파일을 text/markdown으로 발급한다', async () => {
            const result = await service.issueUpload(
                userId,
                { filename: '회고.md', contentType: 'text/markdown', sizeBytes: 3 },
                now
            );
            expect(repository.rows.get(result.attachment_id)!.contentType).toBe('text/markdown');
        });

        it('업로드를 끈 환경에서는 발급하지 않는다', async () => {
            service = new AttachmentService(
                repository as unknown as AttachmentRepository,
                storage,
                config({})
            );
            await expect(service.issueUpload(userId, pdf, now)).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_DISABLED)
            );
            expect(repository.rows.size).toBe(0);
        });

        it('비활성 사용자는 발급하지 않는다', async () => {
            repository.activeUsers.delete(userId);
            await expect(service.issueUpload(userId, pdf, now)).rejects.toEqual(
                new BusinessException(ErrorCode.DEACTIVATED_USER)
            );
        });

        it('업로드 대기 파일이 상한이면 거절하고, 기한이 지난 대기 파일은 세지 않는다', async () => {
            for (let i = 0; i < ATTACHMENT_MAX_ACTIVE_PENDING; i++) {
                await service.issueUpload(userId, pdf, now);
            }
            await expect(service.issueUpload(userId, pdf, now)).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_RATE_LIMITED)
            );
            // 다른 사용자는 영향을 받지 않는다.
            await expect(service.issueUpload(2, pdf, now)).resolves.toBeDefined();

            repository.now = minutes(16);
            await expect(service.issueUpload(userId, pdf, minutes(16))).resolves.toBeDefined();
        });

        it('최근 1시간 발급 횟수가 상한이면 거절한다', async () => {
            for (let i = 0; i < ATTACHMENT_ISSUE_LIMIT_PER_HOUR; i++) {
                const at = new Date(now.getTime() + i * 1000);
                repository.now = at;
                const issued = await service.issueUpload(userId, pdf, at);
                repository.rows.get(issued.attachment_id)!.status = AttachmentStatus.READY;
            }
            await expect(service.issueUpload(userId, pdf, minutes(30))).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_RATE_LIMITED)
            );

            repository.now = minutes(61);
            await expect(service.issueUpload(userId, pdf, minutes(61))).resolves.toBeDefined();
        });

        it('서명에 실패하면 502를 주고 URL을 노출하지 않는다', async () => {
            storage.failSigning = true;
            await expect(service.issueUpload(userId, pdf, now)).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_STORAGE_FAILED)
            );
            // PENDING 행은 업로드 기한이 지나면 정리 작업이 지운다.
            expect([...repository.rows.values()][0].status).toBe(AttachmentStatus.PENDING);
        });
    });

    describe('completeUpload', () => {
        it('파일을 확인하고 READY로 바꾸며 READY로 바뀐 시각부터 24시간 뒤 만료를 설정한다', async () => {
            const { attachment_id } = await issueAndUpload();
            // 요청은 1분에 시작했지만 GCS 확인이 끝나 READY로 바뀐 DB 시각은 3분이다.
            repository.dbNow = minutes(3);

            const result = await service.completeUpload(userId, attachment_id, minutes(1));

            expect(result).toMatchObject({
                attachment_id,
                status: AttachmentStatus.READY,
                filename: '포트폴리오.pdf',
                expires_at: new Date(minutes(3).getTime() + 24 * 60 * 60 * 1000),
            });
            expect(repository.rows.get(attachment_id)!.generation).toBe('1700000000000001');
        });

        it('GCS를 확인하는 사이 업로드 기한이 지나면 410을 주고 READY로 바꾸지 않는다', async () => {
            const { attachment_id } = await issueAndUpload();
            // 요청은 기한(15분) 전인 14분에 시작했지만 GCS 확인이 끝났을 때는 16분이다.
            storage.afterGetMetadata = () => {
                repository.dbNow = minutes(16);
            };

            await expect(
                service.completeUpload(userId, attachment_id, minutes(14))
            ).rejects.toEqual(new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_EXPIRED));
            expect(repository.rows.get(attachment_id)!.status).toBe(AttachmentStatus.PENDING);
        });

        it('이미 READY면 GCS를 다시 확인하지 않고 같은 결과를 준다', async () => {
            const { attachment_id } = await issueAndUpload();
            await service.completeUpload(userId, attachment_id, minutes(1));
            storage.objects.clear();

            await expect(
                service.completeUpload(userId, attachment_id, minutes(2))
            ).resolves.toMatchObject({ status: AttachmentStatus.READY });
        });

        it('다른 사용자의 파일은 찾을 수 없다고 응답한다', async () => {
            const { attachment_id } = await issueAndUpload();
            await expect(service.completeUpload(2, attachment_id, minutes(1))).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_NOT_FOUND)
            );
        });

        it('아직 업로드하지 않았으면 PENDING을 유지하고 다시 호출할 수 있다', async () => {
            const { attachment_id } = await service.issueUpload(userId, pdf, now);
            await expect(service.completeUpload(userId, attachment_id, minutes(1))).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_NOT_FOUND)
            );
            expect(repository.rows.get(attachment_id)!.status).toBe(AttachmentStatus.PENDING);

            storage.put(`attachments/${attachment_id}`, PDF_HEAD, 'application/pdf');
            await expect(
                service.completeUpload(userId, attachment_id, minutes(2))
            ).resolves.toMatchObject({ status: AttachmentStatus.READY });
        });

        it('업로드 기한이 지나면 410을 주고 READY로 바꾸지 않는다', async () => {
            const { attachment_id } = await issueAndUpload();
            await expect(
                service.completeUpload(userId, attachment_id, minutes(15))
            ).rejects.toEqual(new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_EXPIRED));
            expect(repository.rows.get(attachment_id)!.status).toBe(AttachmentStatus.PENDING);
        });

        it.each([
            ['크기가 다름', () => storage.put('KEY', PDF_HEAD, 'application/pdf', 10)],
            ['Content-Type이 다름', () => storage.put('KEY', PDF_HEAD, 'image/png')],
            [
                '파일 내용이 PDF가 아님',
                () => storage.put('KEY', Buffer.from('<html>..'), 'application/pdf'),
            ],
        ])('%s이면 삭제 대상으로 바꾸고 400을 준다', async (_label, upload) => {
            const { attachment_id } = await service.issueUpload(userId, pdf, now);
            const objectKey = `attachments/${attachment_id}`;
            upload();
            storage.objects.set(objectKey, storage.objects.get('KEY')!);

            await expect(service.completeUpload(userId, attachment_id, minutes(1))).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_INVALID_FILE)
            );
            expect(repository.rows.get(attachment_id)!).toMatchObject({
                status: AttachmentStatus.DELETE_PENDING,
                expiresAt: null,
                nextDeleteAt: minutes(1),
            });

            // 삭제 대상이 된 뒤에는 다시 확인해도 READY가 되지 않는다.
            await expect(service.completeUpload(userId, attachment_id, minutes(2))).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_INVALID_STATUS)
            );
        });

        it('동시에 호출된 complete가 먼저 READY로 바꿨으면 성공으로 응답한다', async () => {
            const { attachment_id } = await issueAndUpload();
            storage.afterGetMetadata = () => {
                const row = repository.rows.get(attachment_id)!;
                row.status = AttachmentStatus.READY;
                row.generation = '1700000000000001';
                storage.afterGetMetadata = null;
            };

            await expect(
                service.completeUpload(userId, attachment_id, minutes(1))
            ).resolves.toMatchObject({ status: AttachmentStatus.READY });
        });

        it('확인하는 사이 삭제 대상이 됐으면 READY로 바꾸지 않는다', async () => {
            const { attachment_id } = await issueAndUpload();
            storage.afterGetMetadata = () => {
                repository.rows.get(attachment_id)!.status = AttachmentStatus.DELETE_PENDING;
            };

            await expect(service.completeUpload(userId, attachment_id, minutes(1))).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_INVALID_STATUS)
            );
            expect(repository.rows.get(attachment_id)!.status).toBe(
                AttachmentStatus.DELETE_PENDING
            );
        });

        describe('100MB 제한 전에 발급한 업로드', () => {
            /** 제한 전에 발급돼 신고 크기가 sizeBytes인 PENDING과 같은 크기의 GCS 원본을 만든다. */
            const issueLegacyUpload = async (sizeBytes: number) => {
                const { attachment_id } = await service.issueUpload(userId, pdf, now);
                repository.rows.get(attachment_id)!.sizeBytes = sizeBytes;
                storage.put(`attachments/${attachment_id}`, PDF_HEAD, 'application/pdf', sizeBytes);
                return attachment_id;
            };

            it('신고 크기가 100MB를 넘으면 GCS를 확인하지 않고 삭제 대상으로 바꾼 뒤 4002를 준다', async () => {
                const attachmentId = await issueLegacyUpload(ATTACHMENT_MAX_SIZE_BYTES + 1);
                const getMetadata = jest.spyOn(storage, 'getMetadata');

                await expectFileTooLarge(service.completeUpload(userId, attachmentId, minutes(1)));
                expect(getMetadata).not.toHaveBeenCalled();
                expect(repository.rows.get(attachmentId)!).toMatchObject({
                    status: AttachmentStatus.DELETE_PENDING,
                    expiresAt: null,
                    nextDeleteAt: minutes(1),
                });
            });

            it('정확히 100MB면 READY로 바꾼다', async () => {
                const attachmentId = await issueLegacyUpload(ATTACHMENT_MAX_SIZE_BYTES);
                await expect(
                    service.completeUpload(userId, attachmentId, minutes(1))
                ).resolves.toMatchObject({ status: AttachmentStatus.READY });
            });

            it('이미 READY인 100MB 초과 파일은 그대로 READY로 응답한다', async () => {
                const { attachment_id } = await issueAndUpload();
                await service.completeUpload(userId, attachment_id, minutes(1));
                repository.rows.get(attachment_id)!.sizeBytes = ATTACHMENT_MAX_SIZE_BYTES + 1;

                await expect(
                    service.completeUpload(userId, attachment_id, minutes(2))
                ).resolves.toMatchObject({ status: AttachmentStatus.READY });
                expect(repository.rows.get(attachment_id)!.status).toBe(AttachmentStatus.READY);
            });
        });

        it('업로드를 꺼도 이미 발급한 업로드는 확인할 수 있다', async () => {
            const { attachment_id } = await issueAndUpload();
            service = new AttachmentService(
                repository as unknown as AttachmentRepository,
                storage,
                config({})
            );
            await expect(
                service.completeUpload(userId, attachment_id, minutes(1))
            ).resolves.toMatchObject({ status: AttachmentStatus.READY });
        });
    });
});

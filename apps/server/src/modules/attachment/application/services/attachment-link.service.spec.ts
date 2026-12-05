jest.mock('typeorm-transactional', () => ({ Transactional: () => () => undefined }));
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { ObjectStoragePort } from 'src/common/ports/object-storage.port';
import { AttachmentLinkService } from './attachment-link.service';
import { AttachmentRepository } from '../../infrastructure/repositories/attachment.repository';
import { ExperienceRequestAttachmentRepository } from '../../infrastructure/repositories/experience-request-attachment.repository';
import { Attachment } from '../../domain/attachment.entity';
import { ExperienceRequestAttachment } from '../../domain/experience-request-attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';

const FILE = '8f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5';
const OTHER_FILE = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const REQ = '550e8400-e29b-41d4-a716-446655440000';

class InMemoryAttachments {
    rows = new Map<string, Attachment>();

    findByIdAndUserIdForUpdate(id: string, userId: number): Promise<Attachment | null> {
        const row = this.rows.get(id);
        return Promise.resolve(
            row && row.userId === userId ? Object.assign(new Attachment(), row) : null
        );
    }

    clearExpiry(id: string): Promise<void> {
        this.rows.get(id)!.expiresAt = null;
        return Promise.resolve();
    }
}

class InMemoryLinks {
    rows = new Map<string, ExperienceRequestAttachment>();
    saves = 0;

    private key(userId: number, requestId: string) {
        return `${userId}:${requestId}`;
    }

    findByRequest(userId: number, requestId: string) {
        const row = this.rows.get(this.key(userId, requestId));
        return Promise.resolve(row ? Object.assign(new ExperienceRequestAttachment(), row) : null);
    }

    findByRequestForUpdate(userId: number, requestId: string) {
        return this.findByRequest(userId, requestId);
    }

    save(link: ExperienceRequestAttachment) {
        this.saves++;
        this.rows.set(this.key(link.userId, link.requestId), Object.assign({}, link));
        return Promise.resolve(link);
    }
}

class FakeStorage extends ObjectStoragePort {
    fail = false;
    lastDownload: Parameters<ObjectStoragePort['createDownloadUrl']>[0] | null = null;

    createUploadUrl(): never {
        throw new Error('not used');
    }
    getMetadata(): never {
        throw new Error('not used');
    }
    readHead(): never {
        throw new Error('not used');
    }
    createDownloadUrl(params: Parameters<ObjectStoragePort['createDownloadUrl']>[0]) {
        if (this.fail) {
            return Promise.reject(new Error('signBlob denied'));
        }
        this.lastDownload = params;
        return Promise.resolve(`https://storage.example/${params.objectKey}?sig=secret`);
    }
}

function attachment(overrides: Partial<Attachment> = {}): Attachment {
    return Object.assign(new Attachment(), {
        id: FILE,
        userId: 1,
        objectKey: `attachments/${FILE}`,
        generation: '1700000000000001',
        filename: '포트폴리오.pdf',
        contentType: 'application/pdf',
        sizeBytes: 9,
        status: AttachmentStatus.READY,
        expiresAt: new Date('2026-12-06T00:00:00.000Z'),
        ...overrides,
    });
}

function errorOf(code: ErrorCode, details?: unknown) {
    return new BusinessException(code, details);
}

describe('AttachmentLinkService', () => {
    const now = new Date('2026-12-05T00:00:00.000Z');
    let attachments: InMemoryAttachments;
    let links: InMemoryLinks;
    let storage: FakeStorage;
    let enabled: boolean;
    let service: AttachmentLinkService;

    beforeEach(() => {
        jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        attachments = new InMemoryAttachments();
        links = new InMemoryLinks();
        storage = new FakeStorage();
        enabled = true;
        attachments.rows.set(FILE, attachment());
        service = new AttachmentLinkService(
            attachments as unknown as AttachmentRepository,
            links as unknown as ExperienceRequestAttachmentRepository,
            storage,
            {
                get: (key: string) =>
                    key === 'ATTACHMENT_TICKET_ENABLED' && enabled ? 'true' : undefined,
            } as unknown as ConfigService
        );
    });

    afterEach(() => jest.restoreAllMocks());

    const link = (attachmentId = FILE) =>
        links.save(
            ExperienceRequestAttachment.create({
                userId: 1,
                requestId: REQ,
                attachmentId,
                blockId: '12',
                ticketExpiresAt: new Date('2026-12-05T00:05:00.000Z'),
            })
        );

    describe('prepareTicketAttachment', () => {
        it('첨부가 없으면 null을 주고 아무것도 확인하지 않는다', async () => {
            enabled = false;
            await expect(
                service.prepareTicketAttachment(1, REQ, undefined, false, now)
            ).resolves.toBeNull();
            await expect(
                service.prepareTicketAttachment(1, REQ, [], true, now)
            ).resolves.toBeNull();
        });

        it('READY이고 보관 기한 안의 본인 첨부를 연결할 수 있고, expires_at은 바꾸지 않는다', async () => {
            await expect(service.prepareTicketAttachment(1, REQ, [FILE], false, now)).resolves.toBe(
                FILE
            );
            expect(attachments.rows.get(FILE)!.expiresAt).toEqual(
                new Date('2026-12-06T00:00:00.000Z')
            );
        });

        it('이미 AI가 읽은 첨부(expires_at = NULL)도 다른 턴에 다시 연결할 수 있다', async () => {
            attachments.rows.set(FILE, attachment({ expiresAt: null }));
            await expect(service.prepareTicketAttachment(1, REQ, [FILE], false, now)).resolves.toBe(
                FILE
            );
        });

        it.each([
            ['스위치가 꺼져 있음', () => (enabled = false), ErrorCode.ATTACHMENT_TICKET_DISABLED],
            [
                '다른 사용자의 첨부',
                () => attachments.rows.set(FILE, attachment({ userId: 2 })),
                ErrorCode.ATTACHMENT_NOT_FOUND,
            ],
            [
                '업로드 전(PENDING)',
                () => attachments.rows.set(FILE, attachment({ status: AttachmentStatus.PENDING })),
                ErrorCode.ATTACHMENT_INVALID_STATUS,
            ],
            [
                '삭제 예정',
                () =>
                    attachments.rows.set(
                        FILE,
                        attachment({ status: AttachmentStatus.DELETE_PENDING, expiresAt: null })
                    ),
                ErrorCode.ATTACHMENT_GONE,
            ],
            [
                '보관 기한 경과',
                () => attachments.rows.set(FILE, attachment({ expiresAt: now })),
                ErrorCode.ATTACHMENT_GONE,
            ],
        ])('%s이면 거절한다', async (_label, arrange, code) => {
            arrange();
            await expect(
                service.prepareTicketAttachment(1, REQ, [FILE], false, now)
            ).rejects.toEqual(errorOf(code));
        });

        it('2개 이상이면 거절한다', async () => {
            await expect(
                service.prepareTicketAttachment(1, REQ, [FILE, OTHER_FILE], false, now)
            ).rejects.toEqual(errorOf(ErrorCode.BAD_REQUEST));
        });

        it('같은 request_id로 처음과 같은 첨부를 보내면 허용한다', async () => {
            await link();
            await expect(service.prepareTicketAttachment(1, REQ, [FILE], true, now)).resolves.toBe(
                FILE
            );
        });

        it.each([
            ['다른 첨부로 바꿈', [OTHER_FILE], true, true],
            ['첨부를 뺌', [], true, true],
            ['첨부 없던 요청에 첨부를 추가함', [FILE], true, false],
        ])('같은 request_id로 %s이면 거절한다', async (_label, ids, issued, linked) => {
            if (linked) await link();
            await expect(service.prepareTicketAttachment(1, REQ, ids, issued, now)).rejects.toEqual(
                errorOf(ErrorCode.ATTACHMENT_LINK_MISMATCH)
            );
        });
    });

    describe('saveTicketLink', () => {
        const params = (minute: number) => ({
            userId: 1,
            requestId: REQ,
            attachmentId: FILE,
            blockId: '12',
            ticketExpiresAt: new Date(now.getTime() + minute * 60_000),
        });

        it('처음이면 연결을 만들고, 재발급이면 티켓 만료 시각만 늦춘다', async () => {
            await service.saveTicketLink(params(5));
            await service.saveTicketLink(params(10));
            await service.saveTicketLink(params(7));

            expect(links.rows.size).toBe(1);
            expect([...links.rows.values()][0].ticketExpiresAt).toEqual(params(10).ticketExpiresAt);
            expect(links.saves).toBe(2);
        });
    });

    describe('resolve', () => {
        it('연결된 READY 첨부의 5분짜리 GET URL을 주고 자동 삭제에서 뺀다', async () => {
            await link();
            const res = await service.resolve(1, REQ, FILE, now);

            expect(res).toEqual({
                attachment_id: FILE,
                download_url: `https://storage.example/attachments/${FILE}?sig=secret`,
                url_expires_at: new Date(now.getTime() + 5 * 60_000),
                filename: '포트폴리오.pdf',
                content_type: 'application/pdf',
                size_bytes: 9,
            });
            expect(storage.lastDownload).toEqual({
                objectKey: `attachments/${FILE}`,
                generation: '1700000000000001',
                expiresAt: new Date(now.getTime() + 5 * 60_000),
            });
            expect(attachments.rows.get(FILE)!.expiresAt).toBeNull();
        });

        it('여러 번 호출해도 같은 결과를 주고, 보관 기한이 지난 READY 첨부도 읽을 수 있다', async () => {
            attachments.rows.set(FILE, attachment({ expiresAt: new Date(now.getTime() - 1) }));
            await link();
            await service.resolve(1, REQ, FILE, now);
            await expect(service.resolve(1, REQ, FILE, now)).resolves.toMatchObject({
                attachment_id: FILE,
            });
            expect(attachments.rows.get(FILE)!.expiresAt).toBeNull();
        });

        it.each([
            ['연결이 없음(활동 삭제)', () => Promise.resolve()],
            ['다른 첨부가 연결됨', async () => void (await link(OTHER_FILE))],
            [
                '다른 사용자의 첨부',
                async () => {
                    await link();
                    attachments.rows.set(FILE, attachment({ userId: 2 }));
                },
            ],
        ])('%s이면 URL을 발급하지 않고 파일도 바꾸지 않는다', async (_label, arrange) => {
            await arrange();
            await expect(service.resolve(1, REQ, FILE, now)).rejects.toEqual(
                errorOf(ErrorCode.ATTACHMENT_LINK_NOT_FOUND, { recovery: 'stop' })
            );
            expect(storage.lastDownload).toBeNull();
            expect(attachments.rows.get(FILE)!.expiresAt).not.toBeNull();
        });

        it.each([AttachmentStatus.DELETE_PENDING, AttachmentStatus.DELETED])(
            '%s 첨부는 410과 recovery=stop을 준다',
            async (status) => {
                attachments.rows.set(FILE, attachment({ status, expiresAt: null }));
                await link();
                await expect(service.resolve(1, REQ, FILE, now)).rejects.toEqual(
                    errorOf(ErrorCode.ATTACHMENT_GONE, { recovery: 'stop' })
                );
                expect(storage.lastDownload).toBeNull();
            }
        );

        it('서명에 실패하면 502와 recovery=retry를 주고 URL을 노출하지 않는다', async () => {
            await link();
            storage.fail = true;
            await expect(service.resolve(1, REQ, FILE, now)).rejects.toEqual(
                errorOf(ErrorCode.ATTACHMENT_STORAGE_FAILED, { recovery: 'retry' })
            );
        });
    });
});

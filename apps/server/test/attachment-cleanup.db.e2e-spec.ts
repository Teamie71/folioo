import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import {
    initializeTransactionalContext,
    addTransactionalDataSource,
    deleteDataSourceByName,
} from 'typeorm-transactional';
import { Attachment } from '../src/modules/attachment/domain/attachment.entity';
import { AttachmentStatus } from '../src/modules/attachment/domain/enums/attachment-status.enum';
import { AttachmentRepository } from '../src/modules/attachment/infrastructure/repositories/attachment.repository';
import { AttachmentService } from '../src/modules/attachment/application/services/attachment.service';
import { AttachmentCleanupService } from '../src/modules/attachment/application/services/attachment-cleanup.service';
import { ObjectStoragePort } from '../src/common/ports/object-storage.port';
import { BusinessException } from '../src/common/exceptions/business.exception';
import { ErrorCode } from '../src/common/exceptions/error-code.enum';

const databaseUrl = process.env.ATTACHMENT_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

/**
 * 첨부 목록·삭제·정리 작업의 SQL을 실제 PostgreSQL에서 확인한다 (FO-190).
 * 격리된 로컬 attachment_test DB에서만 돈다.
 */
describeDatabase('Attachment cleanup PostgreSQL queries', () => {
    let db: DataSource;
    let repository: AttachmentRepository;
    let service: AttachmentService;
    let cleanup: AttachmentCleanupService;
    const storage = { deleteObject: jest.fn() };

    beforeAll(async () => {
        const url = new URL(databaseUrl!);
        if (
            !['localhost', '127.0.0.1'].includes(url.hostname) ||
            url.pathname !== '/attachment_test'
        ) {
            throw new Error('Only an isolated local attachment_test database is allowed');
        }
        initializeTransactionalContext();
        db = addTransactionalDataSource(
            new DataSource({
                type: 'postgres',
                url: databaseUrl,
                entities: [Attachment],
                synchronize: false,
                namingStrategy: new SnakeNamingStrategy(),
            })
        );
        await db.initialize();
        await db.query(
            'CREATE TABLE users (id INT PRIMARY KEY, is_active BOOLEAN NOT NULL DEFAULT true)'
        );
        await db.query(`CREATE TYPE block_kind_enum AS ENUM ('EXPERIENCE')`);
        await db.query(`CREATE TABLE block (
            id BIGINT PRIMARY KEY, kind block_kind_enum NOT NULL DEFAULT 'EXPERIENCE', UNIQUE (id, kind)
        )`);
        await db.query(`CREATE TABLE ai_experience_request (
            user_id INT NOT NULL, request_id UUID NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'running',
            lease_expires_at TIMESTAMPTZ NULL, PRIMARY KEY (user_id, request_id)
        )`);
        for (const file of [
            '20261203120000_create_attachment.sql',
            '20261205120000_create_experience_request_attachment.sql',
            '20261207120000_add_attachment_ready_list_index.sql',
            '20261210120100_allow_multiple_attachments_per_request.sql',
        ]) {
            await db.query(readFileSync(join(__dirname, '../supabase/migrations', file), 'utf8'));
        }
        repository = new AttachmentRepository(db.getRepository(Attachment));
        service = new AttachmentService(repository, {} as ObjectStoragePort, new ConfigService({}));
        cleanup = new AttachmentCleanupService(
            repository,
            storage as unknown as ObjectStoragePort,
            new ConfigService({ ATTACHMENT_BUCKET: 'test-bucket' })
        );
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    });

    beforeEach(async () => {
        storage.deleteObject.mockReset().mockResolvedValue(undefined);
        await db.query(
            'TRUNCATE experience_request_attachment, attachment, ai_experience_request, block, users CASCADE'
        );
        await db.query('INSERT INTO users (id) VALUES (1), (2)');
        await db.query('INSERT INTO block (id) VALUES (10)');
    });

    afterAll(async () => {
        jest.restoreAllMocks();
        if (db?.isInitialized) {
            await db.query(
                'DROP TABLE experience_request_attachment, attachment, ai_experience_request, block, users'
            );
            await db.query('DROP TYPE block_kind_enum');
            await db.destroy();
            deleteDataSourceByName('default');
        }
    });

    /** 첨부 행을 만든다. 시각은 DB now() 기준 초 단위 오프셋이다. */
    const insertAttachment = async (params: {
        userId?: number;
        status: AttachmentStatus;
        expiresInSec?: number | null;
        uploadUrlExpiresInSec?: number;
        nextDeleteInSec?: number | null;
        createdAt?: string;
        id?: string;
    }): Promise<string> => {
        const id = params.id ?? randomUUID();
        await db.query(
            `INSERT INTO attachment (id, user_id, object_key, generation, filename, content_type, size_bytes,
                                     status, upload_url_expires_at, expires_at, next_delete_at, created_at)
             VALUES ($1, $2, $10, $3, $4, 'application/pdf', 10, $5,
                     now() + make_interval(secs => $6),
                     CASE WHEN $7::double precision IS NULL THEN NULL ELSE now() + make_interval(secs => $7) END,
                     CASE WHEN $8::double precision IS NULL THEN NULL ELSE now() + make_interval(secs => $8) END,
                     COALESCE($9::timestamptz, now()))`,
            [
                id,
                params.userId ?? 1,
                params.status === AttachmentStatus.PENDING ? null : '1',
                params.status === AttachmentStatus.DELETED ? null : 'a.pdf',
                params.status,
                params.uploadUrlExpiresInSec ?? -3600,
                params.expiresInSec === undefined ? null : params.expiresInSec,
                params.nextDeleteInSec === undefined ? null : params.nextDeleteInSec,
                params.createdAt ?? null,
                `attachments/${id}`,
            ]
        );
        return id;
    };

    const link = async (
        attachmentId: string,
        ticketExpiresInSec: number,
        request?: { status: string; leaseInSec: number | null }
    ): Promise<string> => {
        const requestId = randomUUID();
        await db.query(
            `INSERT INTO experience_request_attachment (user_id, request_id, attachment_id, block_id, ticket_expires_at)
             VALUES (1, $1, $2, 10, now() + make_interval(secs => $3))`,
            [requestId, attachmentId, ticketExpiresInSec]
        );
        if (request) {
            await db.query(
                `INSERT INTO ai_experience_request (user_id, request_id, status, lease_expires_at)
                 VALUES (1, $1, $2,
                         CASE WHEN $3::double precision IS NULL THEN NULL ELSE now() + make_interval(secs => $3) END)`,
                [requestId, request.status, request.leaseInSec]
            );
        }
        return requestId;
    };

    type AttachmentRow = {
        status: AttachmentStatus;
        filename: string | null;
        expires_at: Date | null;
        delete_attempts: number;
        next_delete_in_sec: string | null;
        next_after_upload_sec: string | null;
    };

    const read = async (id: string): Promise<AttachmentRow> => {
        const rows: AttachmentRow[] = await db.query(
            `SELECT status, filename, expires_at, delete_attempts,
                    extract(epoch FROM next_delete_at - now()) AS next_delete_in_sec,
                    extract(epoch FROM next_delete_at - upload_url_expires_at) AS next_after_upload_sec
               FROM attachment WHERE id = $1`,
            [id]
        );
        return rows[0];
    };

    describe('사용 중 판정', () => {
        it.each([
            ['연결 없음', false, null],
            ['티켓 유효, 요청 기록 없음', true, { ticket: 60 }],
            ['티켓 만료 1분 뒤(여유 시간 안)', true, { ticket: -60 }],
            ['티켓 만료 3분 뒤(여유 시간 지남)', false, { ticket: -180 }],
            ['running, lease 유효', true, { ticket: -600, status: 'running', lease: 60 }],
            ['running, lease NULL', true, { ticket: -600, status: 'running', lease: null }],
            ['running, lease 만료', false, { ticket: -600, status: 'running', lease: -1 }],
            ['completed', false, { ticket: 60, status: 'completed', lease: null }],
            ['failed', false, { ticket: 60, status: 'failed', lease: null }],
        ] as const)('%s → 사용 중 %p', async (_label, expected, setup) => {
            const id = await insertAttachment({ status: AttachmentStatus.READY, expiresInSec: 60 });
            if (setup) {
                await link(
                    id,
                    setup.ticket,
                    'status' in setup
                        ? { status: setup.status, leaseInSec: setup.lease }
                        : undefined
                );
            }
            await expect(repository.isInUse(id)).resolves.toBe(expected);
        });

        it('끝난 턴과 진행 중인 턴이 함께 있으면 사용 중이다', async () => {
            const id = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: null,
            });
            await link(id, -600, { status: 'completed', leaseInSec: null });
            await link(id, 60);
            await expect(repository.isInUse(id)).resolves.toBe(true);
        });

        it('한 요청에 여러 첨부를 순서대로 연결하면 각 첨부가 사용 중이고, 같은 순서 번호는 거절한다', async () => {
            const first = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: 60,
            });
            const second = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: 60,
            });
            const third = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: 60,
            });
            const requestId = randomUUID();
            const insertLink = (attachmentId: string, position: number) =>
                db.query(
                    `INSERT INTO experience_request_attachment
                        (user_id, request_id, attachment_id, position, block_id, ticket_expires_at)
                     VALUES (1, $1, $2, $3, 10, now() + interval '60 seconds')`,
                    [requestId, attachmentId, position]
                );
            await insertLink(first, 0);
            await insertLink(second, 1);

            await expect(repository.isInUse(first)).resolves.toBe(true);
            await expect(repository.isInUse(second)).resolves.toBe(true);
            await expect(repository.isInUse(third)).resolves.toBe(false);
            await expect(insertLink(third, 1)).rejects.toThrow(
                /uq_experience_request_attachment_position/
            );
        });
    });

    describe('DELETE /attachments/{id}', () => {
        it('사용 중이면 409이고 상태를 바꾸지 않는다', async () => {
            const id = await insertAttachment({ status: AttachmentStatus.READY, expiresInSec: 60 });
            await link(id, 60);
            await expect(service.deleteAttachment(1, id)).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_IN_USE)
            );
            expect((await read(id)).status).toBe(AttachmentStatus.READY);
        });

        it('READY를 삭제 대상으로 바꾸고, 다시 호출해도 성공한다', async () => {
            const id = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: null,
            });
            await service.deleteAttachment(1, id);
            const row = await read(id);
            expect(row.status).toBe(AttachmentStatus.DELETE_PENDING);
            expect(row.expires_at).toBeNull();
            expect(Number(row.next_delete_in_sec)).toBeLessThanOrEqual(0);
            await expect(service.deleteAttachment(1, id)).resolves.toBeUndefined();
        });

        it('다른 사용자의 첨부는 404', async () => {
            const id = await insertAttachment({ status: AttachmentStatus.READY, userId: 2 });
            await expect(service.deleteAttachment(1, id)).rejects.toEqual(
                new BusinessException(ErrorCode.ATTACHMENT_NOT_FOUND)
            );
        });
    });

    describe('GET /attachments', () => {
        it('READY이고 기한 안인 내 파일만 최신순으로, 같은 시각이어도 빠짐·중복 없이 넘긴다', async () => {
            const same = '2026-12-07 12:00:00.123456+09';
            const ids: string[] = [];
            for (let i = 0; i < 5; i++) {
                ids.push(
                    await insertAttachment({
                        status: AttachmentStatus.READY,
                        expiresInSec: null,
                        createdAt: same,
                    })
                );
            }
            // 1마이크로초 뒤(JS Date로는 같은 밀리초)
            const newer = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: 60,
                createdAt: '2026-12-07 12:00:00.123457+09',
            });
            await insertAttachment({ status: AttachmentStatus.READY, expiresInSec: -1 });
            await insertAttachment({ status: AttachmentStatus.PENDING, expiresInSec: 60 });
            await insertAttachment({ status: AttachmentStatus.DELETED });
            await insertAttachment({ status: AttachmentStatus.READY, userId: 2 });

            const seen: string[] = [];
            let cursor: string | undefined;
            for (let page = 0; page < 10; page++) {
                const result = await service.listReady(1, { cursor, limit: 2 });
                seen.push(...result.items.map((item) => item.attachment_id));
                if (!result.next_cursor) break;
                cursor = result.next_cursor;
            }
            const sameSorted = [...ids].sort().reverse();
            expect(seen).toEqual([newer, ...sameSorted]);
        });
    });

    describe('GET /attachments cursor 경계값', () => {
        const encode = (createdAt: string) =>
            Buffer.from(JSON.stringify([createdAt, randomUUID()]), 'utf8').toString('base64url');

        it.each(['0001-01-01 00:00:00+00', '2026-12-07 12:00:00-15', '2026-12-07 12:00:00+15:59'])(
            '검증을 통과한 cursor(%s)는 DB에서도 받는다',
            async (createdAt) => {
                await expect(
                    service.listReady(1, { cursor: encode(createdAt) })
                ).resolves.toBeDefined();
            }
        );

        it.each(['0000-01-01 00:00:00+00', '2026-12-07 12:00:00+16'])(
            'DB가 받지 않는 cursor(%s)는 400',
            async (createdAt) => {
                await expect(service.listReady(1, { cursor: encode(createdAt) })).rejects.toEqual(
                    new BusinessException(ErrorCode.BAD_REQUEST)
                );
            }
        );
    });

    describe('만료 처리 작업', () => {
        it('기한 지난 PENDING만 삭제 대상으로 바꾼다', async () => {
            const expired = await insertAttachment({
                status: AttachmentStatus.PENDING,
                expiresInSec: -1,
            });
            const active = await insertAttachment({
                status: AttachmentStatus.PENDING,
                expiresInSec: 60,
            });
            await cleanup.expireOnce();
            expect((await read(expired)).status).toBe(AttachmentStatus.DELETE_PENDING);
            expect((await read(active)).status).toBe(AttachmentStatus.PENDING);
        });

        it('기한 지난 READY: 사용 중은 두고, 보낸 파일은 보관하고, 나머지는 삭제 대상으로 바꾼다', async () => {
            const inUse = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: -1,
            });
            await link(inUse, 60);
            const sent = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: -1,
            });
            await link(sent, -600, { status: 'completed', leaseInSec: null });
            const unsent = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: -1,
            });
            await link(unsent, -600); // 티켓만 받고 보내지 않음
            const fresh = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: 60,
            });

            await expect(cleanup.expireOnce()).resolves.toEqual({
                pending: 0,
                deleted: 1,
                retained: 1,
            });
            const inUseRow = await read(inUse);
            expect(inUseRow.status).toBe(AttachmentStatus.READY);
            expect(inUseRow.expires_at).not.toBeNull();
            const sentRow = await read(sent);
            expect(sentRow.status).toBe(AttachmentStatus.READY);
            expect(sentRow.expires_at).toBeNull();
            expect((await read(unsent)).status).toBe(AttachmentStatus.DELETE_PENDING);
            expect((await read(fresh)).status).toBe(AttachmentStatus.READY);
        });

        it('만료 시각이 이른 사용 중 파일이 배치를 채워도 뒤의 미전송 파일을 고른다', async () => {
            const inUse = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: -120,
            });
            await link(inUse, -600, { status: 'running', leaseInSec: null });
            const unsent = await insertAttachment({
                status: AttachmentStatus.READY,
                expiresInSec: -60,
            });

            await expect(repository.lockExpiredReady(1)).resolves.toEqual([unsent]);
            await expect(repository.settleExpiredReady([unsent])).resolves.toEqual({
                deleted: 1,
                retained: 0,
            });
            expect((await read(inUse)).status).toBe(AttachmentStatus.READY);
        });

        it('다른 트랜잭션이 잠근 행은 건너뛴다', async () => {
            const id = await insertAttachment({ status: AttachmentStatus.READY, expiresInSec: -1 });
            const runner = db.createQueryRunner();
            await runner.connect();
            await runner.startTransaction();
            try {
                await runner.query('SELECT id FROM attachment WHERE id = $1 FOR UPDATE', [id]);
                await expect(cleanup.expireOnce()).resolves.toEqual({
                    pending: 0,
                    deleted: 0,
                    retained: 0,
                });
            } finally {
                await runner.rollbackTransaction();
                await runner.release();
            }
            expect((await read(id)).status).toBe(AttachmentStatus.READY);
        });
    });

    describe('GCS 삭제 작업', () => {
        it('업로드 URL 만료 + 10분이 지났으면 지우고 DELETED, 파일명을 비운다', async () => {
            const id = await insertAttachment({
                status: AttachmentStatus.DELETE_PENDING,
                nextDeleteInSec: -1,
                uploadUrlExpiresInSec: -3600,
            });
            await expect(cleanup.deleteOnce()).resolves.toEqual({
                deleted: 1,
                rechecking: 0,
                failed: 0,
                unrecorded: 0,
            });
            expect(storage.deleteObject).toHaveBeenCalledWith(`attachments/${id}`);
            const row = await read(id);
            expect(row.status).toBe(AttachmentStatus.DELETED);
            expect(row.filename).toBeNull();
            expect(row.next_delete_in_sec).toBeNull();
        });

        it('아직 늦은 업로드가 가능하면 그 시각에 한 번 더 지우도록 미룬다', async () => {
            const id = await insertAttachment({
                status: AttachmentStatus.DELETE_PENDING,
                nextDeleteInSec: -1,
                uploadUrlExpiresInSec: 60,
            });
            await expect(cleanup.deleteOnce()).resolves.toEqual({
                deleted: 0,
                rechecking: 1,
                failed: 0,
                unrecorded: 0,
            });
            const row = await read(id);
            expect(row.status).toBe(AttachmentStatus.DELETE_PENDING);
            expect(row.filename).toBe('a.pdf');
            expect(Number(row.next_after_upload_sec)).toBe(600);
        });

        it('삭제를 대기 종료 전에 가져갔으면, 기록이 종료 뒤여도 한 번 더 지우도록 미룬다', async () => {
            // 늦은 업로드 대기 종료(T)는 1분 전이다.
            const id = await insertAttachment({
                status: AttachmentStatus.DELETE_PENDING,
                nextDeleteInSec: -1,
                uploadUrlExpiresInSec: -660,
            });
            const nowRows: Array<{ now: Date }> = await db.query('SELECT now() AS now');
            const now = nowRows[0].now;
            const beforeT = new Date(now.getTime() - 5 * 60 * 1000);

            await expect(repository.recordGcsDeleted(id, beforeT, 600_000)).resolves.toBe(
                'RECHECK'
            );
            const row = await read(id);
            expect(row.status).toBe(AttachmentStatus.DELETE_PENDING);
            expect(row.filename).toBe('a.pdf');
            // T가 이미 지났으므로 다음 실행에서 바로 다시 가져간다.
            expect(Number(row.next_delete_in_sec)).toBeLessThanOrEqual(0);
            const claimed = await repository.claimForGcsDelete(20, 300_000);
            expect(claimed.map((item) => item.id)).toEqual([id]);

            // T 뒤에 가져간 삭제는 DELETED로 확정한다.
            await expect(
                repository.recordGcsDeleted(id, claimed[0].claimedAt, 600_000)
            ).resolves.toBe('DELETED');
            expect((await read(id)).filename).toBeNull();
        });

        it('실패하면 시도 횟수를 늘리고 2^n분 뒤로 미룬다. 차례가 아닌 행은 가져가지 않는다', async () => {
            const id = await insertAttachment({
                status: AttachmentStatus.DELETE_PENDING,
                nextDeleteInSec: -1,
            });
            const later = await insertAttachment({
                status: AttachmentStatus.DELETE_PENDING,
                nextDeleteInSec: 60,
            });
            storage.deleteObject.mockRejectedValue(new Error('503'));

            await expect(cleanup.deleteOnce()).resolves.toEqual({
                deleted: 0,
                rechecking: 0,
                failed: 1,
                unrecorded: 0,
            });
            const row = await read(id);
            expect(row.delete_attempts).toBe(1);
            expect(Math.round(Number(row.next_delete_in_sec))).toBe(120);
            expect(storage.deleteObject).not.toHaveBeenCalledWith(`attachments/${later}`);

            // 다음 실패는 4분 뒤
            await db.query(
                `UPDATE attachment SET next_delete_at = now() - interval '1 second' WHERE id = $1`,
                [id]
            );
            await cleanup.deleteOnce();
            const second = await read(id);
            expect(second.delete_attempts).toBe(2);
            expect(Math.round(Number(second.next_delete_in_sec))).toBe(240);
        });

        it('재시도 간격은 1시간을 넘지 않는다', async () => {
            const id = await insertAttachment({
                status: AttachmentStatus.DELETE_PENDING,
                nextDeleteInSec: -1,
            });
            await db.query('UPDATE attachment SET delete_attempts = 30 WHERE id = $1', [id]);
            storage.deleteObject.mockRejectedValue(new Error('503'));
            await cleanup.deleteOnce();
            expect(Math.round(Number((await read(id)).next_delete_in_sec))).toBe(3600);
        });

        it('가져간 행은 5분 동안 다른 작업이 다시 가져가지 않는다', async () => {
            await insertAttachment({
                status: AttachmentStatus.DELETE_PENDING,
                nextDeleteInSec: -1,
            });
            const first = await repository.claimForGcsDelete(20, 5 * 60 * 1000);
            const second = await repository.claimForGcsDelete(20, 5 * 60 * 1000);
            expect(first).toHaveLength(1);
            expect(second).toHaveLength(0);
            expect(Math.round(Number((await read(first[0].id)).next_delete_in_sec))).toBe(300);
        });

        it('동시에 가져가도 같은 행을 두 번 가져가지 않는다', async () => {
            for (let i = 0; i < 30; i++) {
                await insertAttachment({
                    status: AttachmentStatus.DELETE_PENDING,
                    nextDeleteInSec: -1,
                });
            }
            const [a, b] = await Promise.all([
                repository.claimForGcsDelete(20, 300_000),
                repository.claimForGcsDelete(20, 300_000),
            ]);
            const ids = [...a, ...b].map((item) => item.id);
            expect(new Set(ids).size).toBe(ids.length);
            expect(ids).toHaveLength(30);
        });
    });

    it('탈퇴: 내 PENDING·READY(사용 중 포함)만 삭제 대상으로 바꾼다', async () => {
        const pending = await insertAttachment({
            status: AttachmentStatus.PENDING,
            expiresInSec: 60,
        });
        const ready = await insertAttachment({
            status: AttachmentStatus.READY,
            expiresInSec: null,
        });
        await link(ready, 60);
        const deleted = await insertAttachment({ status: AttachmentStatus.DELETED });
        const other = await insertAttachment({ status: AttachmentStatus.READY, userId: 2 });

        await expect(service.markAllForDeletionOnWithdrawal(1)).resolves.toBe(2);
        expect((await read(pending)).status).toBe(AttachmentStatus.DELETE_PENDING);
        expect((await read(ready)).status).toBe(AttachmentStatus.DELETE_PENDING);
        expect((await read(deleted)).status).toBe(AttachmentStatus.DELETED);
        expect((await read(other)).status).toBe(AttachmentStatus.READY);
    });
});

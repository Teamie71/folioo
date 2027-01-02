import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlertNotifierPort, OperationalAlert } from 'src/common/ports/alert-notifier.port';
import {
    ListedObject,
    ListedObjectPage,
    ObjectStoragePort,
    StoredObjectMetadata,
} from 'src/common/ports/object-storage.port';
import {
    ATTACHMENT_CONSISTENCY_ALERT_KEYS,
    AttachmentConsistencyService,
} from './attachment-consistency.service';
import {
    AttachmentConsistencyRepository,
    AttachmentState,
    ConsistencyClaim,
    ReadyRow,
} from '../../infrastructure/repositories/attachment-consistency.repository';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import { ConsistencyBacklog, ConsistencySummary } from '../../domain/attachment-consistency';
import {
    ATTACHMENT_CONSISTENCY_LEASE_MS,
    ATTACHMENT_CONSISTENCY_RETRY_MS,
    ATTACHMENT_CONSISTENCY_RUN_INTERVAL_MS,
} from '../../domain/attachment-consistency-policy';

const STARTED_AT = new Date('2026-12-29T03:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const OLD = new Date(STARTED_AT.getTime() - 25 * HOUR);
const RECENT = new Date(STARTED_AT.getTime() - 23 * HOUR);
const BEFORE = new Date(STARTED_AT.getTime() - HOUR);
const AFTER = new Date(STARTED_AT.getTime() + 1000);

const id = (n: number) => `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const key = (n: number) => `attachments/${id(n)}`;

type Row = AttachmentState;

class FakeRepository {
    rows = new Map<string, Row>();
    claimResult: ConsistencyClaim | null = {
        token: 'token',
        startedAt: STARTED_AT,
        previousFingerprint: null,
    };
    renewOk = true;
    failureAlertAllowed = true;
    stall: { lastSucceededAt: Date | null } | undefined = undefined;
    backlog: ConsistencyBacklog = { stalePending: 0, overdueDeletion: 0, failingDeletion: 0 };
    finished: Array<{ summary: ConsistencySummary; fingerprint: string | null; alerted: boolean }> =
        [];
    failures: Array<{ message: string; retryMs: number }> = [];
    /** findState 직전에 실행되는 훅. 재확인 직전의 상태 변경을 흉내 낸다. */
    beforeFindState: ((id: string) => void) | null = null;

    claim = jest.fn<Promise<ConsistencyClaim | null>, []>(() => Promise.resolve(this.claimResult));

    renew = jest.fn(() => Promise.resolve(this.renewOk));

    finishSuccess = jest.fn(
        (
            _token: string,
            summary: ConsistencySummary,
            fingerprint: string | null,
            alerted: boolean
        ) => {
            this.finished.push({ summary, fingerprint, alerted });
            return Promise.resolve(true);
        }
    );

    finishFailure = jest.fn((_token: string, message: string, retryMs: number) => {
        this.failures.push({ message, retryMs });
        return Promise.resolve();
    });

    markFailureAlert = jest.fn(() => Promise.resolve(this.failureAlertAllowed));

    markStallAlert = jest.fn(() => Promise.resolve(this.stall));

    findStatusesByIds(ids: string[]): Promise<Map<string, AttachmentStatus>> {
        const result = new Map<string, AttachmentStatus>();
        for (const value of ids) {
            const row = this.rows.get(value);
            if (row) result.set(value, row.status);
        }
        return Promise.resolve(result);
    }

    findReadyInRange(
        after: string | null,
        upTo: string | null,
        limit: number
    ): Promise<ReadyRow[]> {
        const rows = [...this.rows.entries()]
            .filter(([, row]) => row.status === AttachmentStatus.READY)
            .filter(
                ([rowId]) => (after === null || rowId > after) && (upTo === null || rowId <= upTo)
            )
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .slice(0, limit)
            .map(([rowId, row]) => ({
                id: rowId,
                generation: row.generation,
                updatedAt: row.updatedAt,
            }));
        return Promise.resolve(rows);
    }

    findState(value: string): Promise<AttachmentState | null> {
        this.beforeFindState?.(value);
        return Promise.resolve(this.rows.get(value) ?? null);
    }

    countBacklog = jest.fn(() => Promise.resolve(this.backlog));

    put(n: number, status: AttachmentStatus, generation: string | null = '1', updatedAt = BEFORE) {
        this.rows.set(id(n), { status, generation, updatedAt });
    }
}

class FakeStorage extends ObjectStoragePort {
    objects = new Map<string, ListedObject>();
    pageSize = 2;
    listError: Error | null = null;
    pageTokens: Array<string | null> = [];

    createUploadUrl(): never {
        throw new Error('not used');
    }
    createDownloadUrl(): never {
        throw new Error('not used');
    }
    readHead(): never {
        throw new Error('not used');
    }
    deleteObject(): never {
        throw new Error('점검은 파일을 지우지 않는다');
    }

    /** getMetadata 직전에 실행되는 훅. GCS 조회 중의 상태 변경을 흉내 낸다. */
    beforeGetMetadata: ((objectKey: string) => void) | null = null;

    getMetadata(objectKey: string): Promise<StoredObjectMetadata | null> {
        this.beforeGetMetadata?.(objectKey);
        const object = this.objects.get(objectKey);
        return Promise.resolve(
            object ? { generation: object.generation, sizeBytes: 1, contentType: null } : null
        );
    }

    listObjects(params: {
        prefix: string;
        pageToken: string | null;
        maxResults: number;
    }): Promise<ListedObjectPage> {
        if (this.listError) return Promise.reject(this.listError);
        this.pageTokens.push(params.pageToken);
        const names = [...this.objects.keys()]
            .filter((name) => name.startsWith(params.prefix))
            .sort();
        const start = params.pageToken ? Number(params.pageToken) : 0;
        const items = names
            .slice(start, start + this.pageSize)
            .map((name) => this.objects.get(name)!);
        const next = start + this.pageSize < names.length ? String(start + this.pageSize) : null;
        return Promise.resolve({ items, nextPageToken: next });
    }

    put(name: string, createdAt = OLD, generation = '1') {
        this.objects.set(name, { name, generation, createdAt });
    }
}

class FakeAlerts extends AlertNotifierPort {
    sent: OperationalAlert[] = [];
    notify(alert: OperationalAlert): Promise<void> {
        this.sent.push(alert);
        return Promise.resolve();
    }
}

const ENABLED = {
    ATTACHMENT_CONSISTENCY_CHECK_ENABLED: 'true',
    ATTACHMENT_BUCKET: 'bucket',
    APP_PROFILE: 'dev',
};

describe('AttachmentConsistencyService (FO-192)', () => {
    let repository: FakeRepository;
    let storage: FakeStorage;
    let alerts: FakeAlerts;
    const create = (config: Record<string, string> = ENABLED) =>
        new AttachmentConsistencyService(
            repository as unknown as AttachmentConsistencyRepository,
            storage,
            alerts,
            new ConfigService(config)
        );

    beforeEach(() => {
        repository = new FakeRepository();
        storage = new FakeStorage();
        alerts = new FakeAlerts();
        jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => jest.restoreAllMocks());

    const lastSummary = () => repository.finished.at(-1)!.summary;

    describe('실행 조건', () => {
        it.each([
            ['플래그가 꺼져 있으면', { ATTACHMENT_BUCKET: 'bucket' }],
            [
                '플래그 값이 true가 아니면',
                { ...ENABLED, ATTACHMENT_CONSISTENCY_CHECK_ENABLED: '1' },
            ],
            ['버킷이 없으면', { ATTACHMENT_CONSISTENCY_CHECK_ENABLED: 'true' }],
        ])('%s 선점도 하지 않는다', async (_name, config) => {
            await create(config).tick();
            expect(repository.claim).not.toHaveBeenCalled();
            expect(repository.markStallAlert).not.toHaveBeenCalled();
        });

        it('선점 시간과 점검 간격(23시간)으로 선점한다', async () => {
            await create().tick();
            expect(repository.claim).toHaveBeenCalledWith(
                ATTACHMENT_CONSISTENCY_LEASE_MS,
                ATTACHMENT_CONSISTENCY_RUN_INTERVAL_MS
            );
        });

        it('같은 서버에서 이전 실행이 끝나지 않았으면 건너뛴다', async () => {
            let release!: () => void;
            repository.claim.mockImplementationOnce(
                () => new Promise((resolve) => (release = () => resolve(null)))
            );
            const service = create();
            const first = service.tick();
            await service.tick();
            release();
            await first;
            expect(repository.claim).toHaveBeenCalledTimes(1);
        });
    });

    describe('판정', () => {
        it('네 가지 불일치를 찾고 정상·대기 상태는 알리지 않는다', async () => {
            // GCS에만 있음: 오래된 것만 알린다
            storage.put(key(1));
            storage.put(key(2), RECENT);
            // DELETED인데 남음
            repository.put(3, AttachmentStatus.DELETED, null);
            storage.put(key(3));
            // PENDING·DELETE_PENDING은 객체가 있든 없든 정상
            repository.put(4, AttachmentStatus.PENDING, null);
            storage.put(key(4));
            repository.put(5, AttachmentStatus.DELETE_PENDING, null);
            // READY 정상
            repository.put(6, AttachmentStatus.READY, '6');
            storage.put(key(6), OLD, '6');
            // READY인데 generation이 다름
            repository.put(7, AttachmentStatus.READY, '7');
            storage.put(key(7), OLD, '70');
            // READY인데 객체 없음: 중간 범위와 마지막 객체 뒤
            repository.put(8, AttachmentStatus.READY, '8');
            storage.put(key(9));
            repository.put(9, AttachmentStatus.DELETE_PENDING, null);
            repository.put(20, AttachmentStatus.READY, '20');
            // 형식이 다른 객체는 건수만
            storage.put('attachments/홍길동_포트폴리오.pdf');

            await create().tick();

            const summary = lastSummary();
            expect(summary.issues.ORPHAN).toEqual({ count: 1, sampleIds: [id(1)] });
            expect(summary.issues.DELETED_REMAINS).toEqual({ count: 1, sampleIds: [id(3)] });
            expect(summary.issues.GENERATION_MISMATCH).toEqual({ count: 1, sampleIds: [id(7)] });
            expect(summary.issues.READY_MISSING).toEqual({ count: 2, sampleIds: [id(8), id(20)] });
            expect(summary.unknownKeys).toBe(1);
            expect(summary.checkedObjects).toBe(8);
            expect(summary.checkedReadyRows).toBe(4);
            // 목록을 여러 쪽으로 나눠 읽었다
            expect(storage.pageTokens.length).toBe(4);
        });

        it('점검 시작 뒤에 바뀐 READY는 건너뛴다', async () => {
            repository.put(1, AttachmentStatus.READY, '1', AFTER);
            await create().tick();
            expect(lastSummary().issues.READY_MISSING.count).toBe(0);
            expect(repository.finished.at(-1)!.fingerprint).toBeNull();
        });

        it('재확인 때 이미 해소된 후보는 세지 않는다', async () => {
            repository.put(1, AttachmentStatus.READY, '1');
            repository.put(2, AttachmentStatus.READY, '2');
            repository.beforeFindState = (value) => {
                // 1: 그사이 사용자가 지움, 2: 그사이 객체가 보임(목록 이후 업로드 완료와 같은 경우)
                if (value === id(1)) repository.put(1, AttachmentStatus.DELETE_PENDING, null);
                if (value === id(2)) storage.put(key(2), OLD, '2');
            };
            await create().tick();
            expect(lastSummary().issues.READY_MISSING.count).toBe(0);
        });

        it('GCS 조회 중에 삭제된 READY는 세지 않는다', async () => {
            // 1: 조회 중 사용자가 지우고 정리 작업이 원본을 지움, 2: 객체가 바뀌는 중 사용자가 지움
            repository.put(1, AttachmentStatus.READY, '1');
            repository.put(2, AttachmentStatus.READY, '1');
            storage.put(key(2), OLD, '2');
            storage.beforeGetMetadata = (objectKey) => {
                if (objectKey === key(1)) repository.put(1, AttachmentStatus.DELETE_PENDING, null);
                if (objectKey === key(2)) repository.put(2, AttachmentStatus.DELETE_PENDING, null);
            };
            await create().tick();
            expect(lastSummary().issues.READY_MISSING.count).toBe(0);
            expect(lastSummary().issues.GENERATION_MISMATCH.count).toBe(0);
        });

        it('형식이 다른 객체만 있는 쪽이 있어도 READY 범위를 빠뜨리지 않는다', async () => {
            storage.pageSize = 1;
            storage.put(key(1));
            repository.put(1, AttachmentStatus.READY, '1');
            storage.put('attachments/zz-1');
            storage.put('attachments/zz-2');
            repository.put(5, AttachmentStatus.READY, '5');
            await create().tick();
            expect(lastSummary().issues.READY_MISSING).toEqual({ count: 1, sampleIds: [id(5)] });
            expect(lastSummary().checkedReadyRows).toBe(2);
        });

        it('점검은 파일을 지우지 않는다', async () => {
            const deleteSpy = jest.spyOn(storage, 'deleteObject');
            storage.put(key(1));
            await create().tick();
            expect(deleteSpy).not.toHaveBeenCalled();
        });
    });

    describe('알림', () => {
        it('불일치가 있으면 건수와 id 샘플만 담아 알린다', async () => {
            storage.put(key(1));
            repository.backlog = { stalePending: 0, overdueDeletion: 2, failingDeletion: 0 };
            await create().tick();

            expect(alerts.sent).toHaveLength(1);
            const alert = alerts.sent[0];
            expect(alert.key).toBe(ATTACHMENT_CONSISTENCY_ALERT_KEYS.MISMATCH);
            expect(alert.lines).toEqual(
                expect.arrayContaining([
                    '환경: dev',
                    `GCS에만 있는 파일(DB 행 없음): 1건 (예: ${id(1)})`,
                    '삭제 차례가 1시간 넘게 지난 DELETE_PENDING: 2건',
                ])
            );
            expect(JSON.stringify(alert)).not.toContain('bucket');
            expect(alert.data).toMatchObject({ orphan: 1, overdueDeletion: 2 });
            expect(repository.finished[0].alerted).toBe(true);
            expect(repository.finished[0].fingerprint).toEqual(expect.any(String));
        });

        it('직전과 같은 불일치면 다시 알리지 않는다', async () => {
            storage.put(key(1));
            await create().tick();
            const fingerprint = repository.finished[0].fingerprint;

            repository.claimResult = {
                ...repository.claimResult!,
                previousFingerprint: fingerprint,
            };
            await create().tick();

            expect(alerts.sent).toHaveLength(1);
            expect(repository.finished[1]).toMatchObject({ fingerprint, alerted: false });
        });

        it('불일치가 바뀌면 다시 알린다', async () => {
            storage.put(key(1));
            await create().tick();
            repository.claimResult = {
                ...repository.claimResult!,
                previousFingerprint: repository.finished[0].fingerprint,
            };
            storage.put(key(2));
            await create().tick();
            expect(alerts.sent).toHaveLength(2);
        });

        it('불일치가 없으면 알리지 않고 지문을 비운다', async () => {
            repository.put(1, AttachmentStatus.READY, '1');
            storage.put(key(1), OLD, '1');
            await create().tick();
            expect(alerts.sent).toHaveLength(0);
            expect(repository.finished[0]).toMatchObject({ fingerprint: null, alerted: false });
        });
    });

    describe('실패·멈춤', () => {
        it('실패하면 1시간 뒤 재시도로 기록하고, 하루 한 번만 메시지 없이 알린다', async () => {
            storage.listError = Object.assign(
                new Error(
                    'request to https://storage.googleapis.com/storage/v1/b/bucket/o failed, bucket 접근 거부'
                ),
                { code: 403 }
            );
            await create().tick();

            // DB 기록에는 URL과 버킷 이름을 가려서 남긴다.
            expect(repository.failures).toEqual([
                {
                    message: 'request to [url] failed, [bucket] 접근 거부',
                    retryMs: ATTACHMENT_CONSISTENCY_RETRY_MS,
                },
            ]);
            expect(alerts.sent).toHaveLength(1);
            expect(alerts.sent[0].key).toBe(ATTACHMENT_CONSISTENCY_ALERT_KEYS.FAILED);
            expect(alerts.sent[0].lines).toContain('오류: Error (code 403)');
            expect(JSON.stringify(alerts.sent[0])).not.toContain('storage.googleapis.com');

            repository.failureAlertAllowed = false;
            await create().tick();
            expect(repository.failures).toHaveLength(2);
            expect(alerts.sent).toHaveLength(1);
        });

        it('선점을 잃으면 기록·알림 없이 멈춘다', async () => {
            storage.put(key(1));
            repository.renewOk = false;
            await create().tick();
            expect(repository.finishSuccess).not.toHaveBeenCalled();
            expect(repository.finishFailure).not.toHaveBeenCalled();
            expect(alerts.sent).toHaveLength(0);
        });

        it('알림 직전에 선점을 잃었으면 알리지 않는다', async () => {
            storage.put(key(1));
            await create().tick();
            const renewCalls = repository.renew.mock.calls.length;
            expect(alerts.sent).toHaveLength(1);
            expect(renewCalls).toBeGreaterThan(0);

            // 같은 점검에서 마지막 연장(알림 직전)만 실패시킨다.
            repository = new FakeRepository();
            alerts = new FakeAlerts();
            let calls = 0;
            repository.renew.mockImplementation(() => Promise.resolve(++calls < renewCalls));
            await create().tick();
            expect(calls).toBe(renewCalls);
            expect(alerts.sent).toHaveLength(0);
            expect(repository.finishSuccess).not.toHaveBeenCalled();
            expect(repository.finishFailure).not.toHaveBeenCalled();
        });

        it('선점하지 못한 서버는 멈춤을 확인해 알린다', async () => {
            repository.claimResult = null;
            await create().tick();
            expect(alerts.sent).toHaveLength(0);

            repository.stall = { lastSucceededAt: new Date('2026-12-27T00:00:00.000Z') };
            await create().tick();
            expect(alerts.sent).toHaveLength(1);
            expect(alerts.sent[0].key).toBe(ATTACHMENT_CONSISTENCY_ALERT_KEYS.STALLED);
            expect(alerts.sent[0].lines).toContain('마지막 성공: 2026-12-27T00:00:00.000Z');
        });
    });
});

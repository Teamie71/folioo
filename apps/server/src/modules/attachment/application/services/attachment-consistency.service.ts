import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { AlertNotifierPort } from 'src/common/ports/alert-notifier.port';
import { ListedObject, ObjectStoragePort } from 'src/common/ports/object-storage.port';
import {
    AttachmentConsistencyRepository,
    ConsistencyClaim,
} from '../../infrastructure/repositories/attachment-consistency.repository';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import { ATTACHMENT_DELETE_ALERT_ATTEMPTS } from '../../domain/attachment-policy';
import {
    ATTACHMENT_CONSISTENCY_ALERT_COOLDOWN_MS,
    ATTACHMENT_CONSISTENCY_BACKLOG_MS,
    ATTACHMENT_CONSISTENCY_ERROR_MAX_LENGTH,
    ATTACHMENT_CONSISTENCY_LEASE_MS,
    ATTACHMENT_CONSISTENCY_MIN_OBJECT_AGE_MS,
    ATTACHMENT_CONSISTENCY_PAGE_SIZE,
    ATTACHMENT_CONSISTENCY_READY_BATCH_SIZE,
    ATTACHMENT_CONSISTENCY_RECHECK_LIMIT,
    ATTACHMENT_CONSISTENCY_RETRY_MS,
    ATTACHMENT_CONSISTENCY_RUN_INTERVAL_MS,
    ATTACHMENT_CONSISTENCY_STALL_MS,
    ATTACHMENT_CONSISTENCY_TICK_MS,
    ATTACHMENT_OBJECT_PREFIX,
} from '../../domain/attachment-consistency-policy';
import {
    attachmentIdOf,
    ConsistencyIssue,
    ConsistencySummary,
    ConsistencyTally,
    describeSummary,
} from '../../domain/attachment-consistency';

const RUNBOOK = 'apps/server/docs/development/ATTACHMENT_CONSISTENCY_RUNBOOK.md';
/** 재확인 중 선점을 연장하는 간격(건수) */
const RECHECK_RENEW_EVERY = 50;

export const ATTACHMENT_CONSISTENCY_ALERT_KEYS = {
    MISMATCH: 'attachment-consistency.mismatch',
    FAILED: 'attachment-consistency.failed',
    STALLED: 'attachment-consistency.stalled',
} as const;

/** 선점을 잃었을 때. 다른 서버가 이어서 점검하므로 실패로 기록하지 않는다. */
class LeaseLostError extends Error {
    constructor() {
        super('첨부 불일치 점검 선점을 잃었습니다');
    }
}

/**
 * 첨부 GCS·DB 불일치 점검 (FO-192).
 *
 * 정상적인 재시도와 정리 작업(FO-190)으로 해결되지 않는 불일치(콘솔에서 직접 삭제, lifecycle 설정 실수,
 * DB 백업 복구 등)를 하루 한 번 찾아 알린다. **파일을 지우지 않는다.**
 *
 * 1. 10분마다 각 서버가 상태 행을 선점해 본다. 마지막 성공 뒤 23시간이 지난 한 서버만 선점한다.
 * 2. GCS `attachments/` 목록을 이름 순서로 1,000개씩 읽고, 같은 id 범위의 DB 행과 맞대어 비교한다.
 *    - 목록의 객체: DB 행이 없거나 DELETED면 불일치(생성 후 24시간 지난 객체만)
 *    - 범위 안의 READY 행: 객체가 없거나 generation이 다르면 후보. 점검 시작 뒤에 바뀐 행은 건너뛴다.
 * 3. READY 후보는 DB 행과 GCS 메타데이터를 다시 읽어 확인한 것만 센다(목록과 조회 사이의 complete·삭제 대비).
 * 4. 정리 작업이 오래 처리하지 못한 PENDING·DELETE_PENDING 수를 센다.
 * 5. 결과 지문이 직전과 다를 때만 알린다. 같으면 info 로그만 남긴다.
 *
 * 실패하면 1시간 뒤 다시 시도하고 실패 알림은 하루 한 번 보낸다.
 * 마지막 성공 뒤 26시간이 지나면 점검이 멈췄다고 하루 한 번 알린다.
 * `ATTACHMENT_CONSISTENCY_CHECK_ENABLED=true`이고 `ATTACHMENT_BUCKET`이 있을 때만 돈다.
 * DB를 백업에서 복구하는 동안에는 이 값을 꺼서 복구 중의 차이를 알리지 않게 한다.
 */
@Injectable()
export class AttachmentConsistencyService {
    private readonly logger = new Logger(AttachmentConsistencyService.name);
    private running = false;

    constructor(
        private readonly repository: AttachmentConsistencyRepository,
        private readonly objectStorage: ObjectStoragePort,
        private readonly alertNotifier: AlertNotifierPort,
        private readonly configService: ConfigService
    ) {}

    @Interval(ATTACHMENT_CONSISTENCY_TICK_MS)
    async tick(): Promise<void> {
        if (this.running || !this.isEnabled()) return;
        this.running = true;
        try {
            const claim = await this.repository.claim(
                ATTACHMENT_CONSISTENCY_LEASE_MS,
                ATTACHMENT_CONSISTENCY_RUN_INTERVAL_MS
            );
            if (claim) {
                await this.runClaimed(claim);
            } else {
                await this.checkStall();
            }
        } catch (error) {
            this.logger.error(
                '첨부 불일치 점검 작업 실패',
                error instanceof Error ? error.stack : undefined
            );
        } finally {
            this.running = false;
        }
    }

    private isEnabled(): boolean {
        return (
            this.configService.get<string>('ATTACHMENT_CONSISTENCY_CHECK_ENABLED') === 'true' &&
            Boolean(this.configService.get<string>('ATTACHMENT_BUCKET'))
        );
    }

    /** 선점한 점검을 끝까지 돌리고 결과를 기록한다. 실패는 기록하고 알린 뒤 삼킨다. */
    async runClaimed(claim: ConsistencyClaim): Promise<void> {
        const startedMs = Date.now();
        try {
            const { summary, fingerprint } = await this.inspect(claim);
            const durationMs = Date.now() - startedMs;
            const shouldAlert = fingerprint !== null && fingerprint !== claim.previousFingerprint;
            if (shouldAlert) {
                // 마지막 연장 뒤 선점을 잃었으면 다른 서버의 결과와 겹치므로 알리지 않는다.
                await this.renew(claim);
                await this.alertNotifier.notify({
                    key: ATTACHMENT_CONSISTENCY_ALERT_KEYS.MISMATCH,
                    title: '첨부 GCS·DB 불일치 발견',
                    lines: [
                        `환경: ${this.environment()}`,
                        ...describeSummary(summary),
                        `점검: 객체 ${summary.checkedObjects}개, READY ${summary.checkedReadyRows}개, ${Math.round(durationMs / 1000)}초`,
                        `대응 절차: ${RUNBOOK}`,
                    ],
                    data: this.alertData(summary),
                });
            }
            const recorded = await this.repository.finishSuccess(
                claim.token,
                { ...summary, durationMs },
                fingerprint,
                shouldAlert
            );
            if (!recorded) {
                this.logger.warn('첨부 불일치 점검 결과를 기록하지 못했습니다(선점을 잃음)');
                return;
            }
            const outcome =
                fingerprint === null
                    ? '불일치 없음'
                    : shouldAlert
                      ? '불일치 알림'
                      : '직전과 같은 불일치(알림 생략)';
            this.logger.log(
                `첨부 불일치 점검 완료: ${outcome}, 객체 ${summary.checkedObjects}, READY ${summary.checkedReadyRows}, ${durationMs}ms`
            );
        } catch (error) {
            if (error instanceof LeaseLostError) {
                this.logger.warn(error.message);
                return;
            }
            await this.recordFailure(claim, error);
        }
    }

    private async inspect(
        claim: ConsistencyClaim
    ): Promise<{ summary: ConsistencySummary; fingerprint: string | null }> {
        const objectCutoff = claim.startedAt.getTime() - ATTACHMENT_CONSISTENCY_MIN_OBJECT_AGE_MS;
        const tally = new ConsistencyTally();
        const readyCandidates: string[] = [];
        let pageToken: string | null = null;
        // 이전 쪽까지 비교를 끝낸 id 범위의 끝. 다음 쪽은 이 id 뒤부터 맡는다.
        let comparedUpTo: string | null = null;

        do {
            const page = await this.objectStorage.listObjects({
                prefix: ATTACHMENT_OBJECT_PREFIX,
                pageToken,
                maxResults: ATTACHMENT_CONSISTENCY_PAGE_SIZE,
            });
            tally.checkedObjects += page.items.length;

            // 목록은 이름 순서라 id도 오름차순으로 들어간다.
            const objects = new Map<string, ListedObject>();
            for (const item of page.items) {
                const id = attachmentIdOf(item.name);
                if (id) {
                    objects.set(id, item);
                } else {
                    tally.unknownKeys += 1;
                }
            }

            await this.compareObjects(objects, objectCutoff, tally);

            const isLastPage = page.nextPageToken === null;
            // 마지막 쪽은 그 뒤의 READY 행까지 모두 맡는다. 형식이 다른 객체만 있는 쪽은 범위를 넘긴다.
            if (isLastPage || objects.size > 0) {
                const upTo = isLastPage ? null : [...objects.keys()][objects.size - 1];
                await this.compareReadyRange(
                    comparedUpTo,
                    upTo,
                    objects,
                    claim.startedAt,
                    tally,
                    readyCandidates
                );
                comparedUpTo = upTo;
            }

            await this.renew(claim);
            pageToken = page.nextPageToken;
        } while (pageToken !== null);

        await this.recheckReady(claim, readyCandidates, tally);

        const backlog = await this.repository.countBacklog(
            ATTACHMENT_CONSISTENCY_BACKLOG_MS,
            ATTACHMENT_DELETE_ALERT_ATTEMPTS
        );
        return tally.summarize(backlog);
    }

    /** GCS 객체 → DB: 행이 없거나 DELETED인 오래된 객체를 센다. */
    private async compareObjects(
        objects: Map<string, ListedObject>,
        objectCutoff: number,
        tally: ConsistencyTally
    ): Promise<void> {
        if (objects.size === 0) return;
        const statuses = await this.repository.findStatusesByIds([...objects.keys()]);
        for (const [id, object] of objects) {
            // 방금 올렸거나 늦게 올라온 객체는 판정하지 않는다.
            if (object.createdAt.getTime() > objectCutoff) continue;
            const status = statuses.get(id);
            if (status === undefined) {
                tally.add(ConsistencyIssue.ORPHAN, id);
            } else if (status === AttachmentStatus.DELETED) {
                tally.add(ConsistencyIssue.DELETED_REMAINS, id);
            }
        }
    }

    /** DB READY → GCS: (afterId, upToId] 범위의 READY 행 중 객체가 없거나 generation이 다른 행을 후보로 모은다. */
    private async compareReadyRange(
        afterId: string | null,
        upToId: string | null,
        objects: Map<string, ListedObject>,
        startedAt: Date,
        tally: ConsistencyTally,
        candidates: string[]
    ): Promise<void> {
        let cursor = afterId;
        for (;;) {
            const rows = await this.repository.findReadyInRange(
                cursor,
                upToId,
                ATTACHMENT_CONSISTENCY_READY_BATCH_SIZE
            );
            for (const row of rows) {
                tally.checkedReadyRows += 1;
                // 점검 시작 뒤에 READY가 됐거나 바뀐 행은 목록과 시점이 달라 다음 점검에서 본다.
                if (row.updatedAt.getTime() >= startedAt.getTime()) continue;
                const object = objects.get(row.id);
                if (object && object.generation === row.generation) continue;
                if (candidates.length < ATTACHMENT_CONSISTENCY_RECHECK_LIMIT) {
                    candidates.push(row.id);
                } else {
                    tally.unverifiedReady += 1;
                }
            }
            if (rows.length < ATTACHMENT_CONSISTENCY_READY_BATCH_SIZE) return;
            cursor = rows[rows.length - 1].id;
        }
    }

    /** READY 후보를 DB와 GCS에서 다시 읽어 지금도 어긋난 것만 센다. */
    private async recheckReady(
        claim: ConsistencyClaim,
        candidates: string[],
        tally: ConsistencyTally
    ): Promise<void> {
        for (const [index, id] of candidates.entries()) {
            if (index > 0 && index % RECHECK_RENEW_EVERY === 0) {
                await this.renew(claim);
            }
            const state = await this.repository.findState(id);
            if (
                !state ||
                state.status !== AttachmentStatus.READY ||
                state.updatedAt.getTime() >= claim.startedAt.getTime()
            ) {
                continue;
            }
            const metadata = await this.objectStorage.getMetadata(Attachment.objectKeyOf(id));
            if (metadata && metadata.generation === state.generation) continue;
            // GCS 조회 중 사용자 삭제 등으로 행이 바뀌었으면 정상 변경이므로 세지 않는다.
            const latest = await this.repository.findState(id);
            if (
                !latest ||
                latest.status !== AttachmentStatus.READY ||
                latest.updatedAt.getTime() >= claim.startedAt.getTime() ||
                latest.generation !== state.generation
            ) {
                continue;
            }
            tally.add(
                metadata ? ConsistencyIssue.GENERATION_MISMATCH : ConsistencyIssue.READY_MISSING,
                id
            );
        }
    }

    private async renew(claim: ConsistencyClaim): Promise<void> {
        if (!(await this.repository.renew(claim.token, ATTACHMENT_CONSISTENCY_LEASE_MS))) {
            throw new LeaseLostError();
        }
    }

    private async recordFailure(claim: ConsistencyClaim, error: unknown): Promise<void> {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(
            '첨부 불일치 점검 실패',
            error instanceof Error ? error.stack : undefined
        );
        await this.repository.finishFailure(
            claim.token,
            maskStorageDetails(message, this.configService.get<string>('ATTACHMENT_BUCKET')).slice(
                0,
                ATTACHMENT_CONSISTENCY_ERROR_MAX_LENGTH
            ),
            ATTACHMENT_CONSISTENCY_RETRY_MS
        );
        if (await this.repository.markFailureAlert(ATTACHMENT_CONSISTENCY_ALERT_COOLDOWN_MS)) {
            // 에러 메시지에는 버킷 이름이 들어갈 수 있어 알림에는 종류와 코드만 넣는다.
            await this.alertNotifier.notify({
                key: ATTACHMENT_CONSISTENCY_ALERT_KEYS.FAILED,
                title: '첨부 GCS·DB 불일치 점검 실패',
                lines: [
                    `환경: ${this.environment()}`,
                    `오류: ${errorKindOf(error)}`,
                    '1시간 뒤 다시 시도합니다. 자세한 내용은 서버 로그와 attachment_consistency_check.last_error를 확인하세요.',
                    `대응 절차: ${RUNBOOK}`,
                ],
            });
        }
    }

    /** 점검을 선점하지 못한 서버가 점검이 멈췄는지 확인한다. */
    private async checkStall(): Promise<void> {
        const stalled = await this.repository.markStallAlert(
            ATTACHMENT_CONSISTENCY_STALL_MS,
            ATTACHMENT_CONSISTENCY_ALERT_COOLDOWN_MS
        );
        if (!stalled) return;
        await this.alertNotifier.notify({
            key: ATTACHMENT_CONSISTENCY_ALERT_KEYS.STALLED,
            title: '첨부 GCS·DB 불일치 점검 지연',
            lines: [
                `환경: ${this.environment()}`,
                `마지막 성공: ${stalled.lastSucceededAt?.toISOString() ?? '없음'}`,
                '26시간 넘게 점검이 끝나지 않았습니다. 실패 기록과 서버 로그를 확인하세요.',
                `대응 절차: ${RUNBOOK}`,
            ],
        });
    }

    private environment(): string {
        return this.configService.get<string>('APP_PROFILE') ?? 'local';
    }

    private alertData(summary: ConsistencySummary): Record<string, number> {
        return {
            orphan: summary.issues[ConsistencyIssue.ORPHAN].count,
            deletedRemains: summary.issues[ConsistencyIssue.DELETED_REMAINS].count,
            readyMissing: summary.issues[ConsistencyIssue.READY_MISSING].count,
            generationMismatch: summary.issues[ConsistencyIssue.GENERATION_MISMATCH].count,
            unverifiedReady: summary.unverifiedReady,
            unknownKeys: summary.unknownKeys,
            stalePending: summary.backlog.stalePending,
            overdueDeletion: summary.backlog.overdueDeletion,
            failingDeletion: summary.backlog.failingDeletion,
        };
    }
}

/** 알림에 넣을 오류 종류. 메시지 본문은 넣지 않는다. */
function errorKindOf(error: unknown): string {
    if (!(error instanceof Error)) return 'Unknown';
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' || typeof code === 'number'
        ? `${error.name} (code ${code})`
        : error.name;
}

/**
 * DB(`last_error`)에 남길 오류 메시지에서 요청 URL과 버킷 이름을 가린다.
 * 네트워크 오류 메시지에는 GCS 요청 URL(버킷 이름 포함)이 들어갈 수 있다.
 */
function maskStorageDetails(message: string, bucket: string | undefined): string {
    let masked = message.replace(/(?:https?|gs):\/\/\S+/g, '[url]');
    if (bucket) masked = masked.split(bucket).join('[bucket]');
    return masked;
}

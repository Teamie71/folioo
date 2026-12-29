import { createHash, Hash } from 'crypto';
import { ATTACHMENT_CONSISTENCY_SAMPLE_SIZE } from './attachment-consistency-policy';

/**
 * 첨부 GCS·DB 불일치 판정 (FO-192)
 *
 * - ORPHAN: GCS에 객체가 있는데 DB 행이 없다(생성 후 24시간 지난 객체만)
 * - DELETED_REMAINS: DB는 DELETED인데 GCS 객체가 남았다(생성 후 24시간 지난 객체만)
 * - READY_MISSING: DB는 READY인데 GCS 객체가 없다(다시 확인한 것만)
 * - GENERATION_MISMATCH: DB는 READY인데 GCS 객체의 generation이 다르다(다시 확인한 것만)
 *
 * PENDING과 DELETE_PENDING은 업로드·삭제를 기다리는 정상 상태라 객체가 있든 없든 판정하지 않는다.
 * 정리 작업이 오래 처리하지 못한 행은 정체(backlog) 건수로 따로 센다.
 */
export enum ConsistencyIssue {
    ORPHAN = 'ORPHAN',
    DELETED_REMAINS = 'DELETED_REMAINS',
    READY_MISSING = 'READY_MISSING',
    GENERATION_MISMATCH = 'GENERATION_MISMATCH',
}

export const CONSISTENCY_ISSUES: readonly ConsistencyIssue[] = [
    ConsistencyIssue.ORPHAN,
    ConsistencyIssue.DELETED_REMAINS,
    ConsistencyIssue.READY_MISSING,
    ConsistencyIssue.GENERATION_MISMATCH,
];

export const CONSISTENCY_ISSUE_LABELS: Readonly<Record<ConsistencyIssue, string>> = {
    [ConsistencyIssue.ORPHAN]: 'GCS에만 있는 파일(DB 행 없음)',
    [ConsistencyIssue.DELETED_REMAINS]: 'DELETED인데 GCS에 남은 파일',
    [ConsistencyIssue.READY_MISSING]: 'GCS에 없는 READY 파일',
    [ConsistencyIssue.GENERATION_MISMATCH]: 'generation이 다른 READY 파일',
};

/** 정리 작업이 처리하지 못하고 쌓인 행 수 */
export type ConsistencyBacklog = {
    /** 업로드 기한이 1시간 넘게 지났는데 PENDING인 행 */
    stalePending: number;
    /** 삭제 차례가 1시간 넘게 지났는데 DELETE_PENDING인 행 */
    overdueDeletion: number;
    /** GCS 삭제가 알림 기준 횟수 이상 실패한 DELETE_PENDING 행 */
    failingDeletion: number;
};

export type ConsistencySummary = {
    issues: Record<ConsistencyIssue, { count: number; sampleIds: string[] }>;
    /** `attachments/` 아래인데 이름이 `attachments/{uuid}` 형식이 아닌 객체 수. 이름은 남기지 않는다 */
    unknownKeys: number;
    /** 재확인 한도를 넘어 다시 확인하지 못한 READY 불일치 후보 수 */
    unverifiedReady: number;
    backlog: ConsistencyBacklog;
    checkedObjects: number;
    checkedReadyRows: number;
};

const OBJECT_NAME_PATTERN =
    /^attachments\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/**
 * 객체 이름에서 첨부 id를 꺼낸다. `attachments/{소문자 uuid}`가 아니면 null.
 * 서버가 만드는 id는 소문자 uuid라, 이 형식의 이름 순서는 DB uuid 순서와 같다.
 */
export function attachmentIdOf(objectName: string): string | null {
    return OBJECT_NAME_PATTERN.exec(objectName)?.[1] ?? null;
}

/**
 * 점검 결과를 모은다. 유형별 건수, 샘플 id, 전체 id 집합의 해시를 쌓는다.
 * id는 목록·DB에서 정해진 순서(id 오름차순)로 들어오므로 같은 결과면 해시도 같다.
 */
export class ConsistencyTally {
    unknownKeys = 0;
    unverifiedReady = 0;
    checkedObjects = 0;
    checkedReadyRows = 0;

    private readonly counts = new Map<ConsistencyIssue, number>();
    private readonly samples = new Map<ConsistencyIssue, string[]>();
    private readonly hashes = new Map<ConsistencyIssue, Hash>();

    add(issue: ConsistencyIssue, attachmentId: string): void {
        this.counts.set(issue, (this.counts.get(issue) ?? 0) + 1);
        const samples = this.samples.get(issue) ?? [];
        if (samples.length < ATTACHMENT_CONSISTENCY_SAMPLE_SIZE) {
            samples.push(attachmentId);
            this.samples.set(issue, samples);
        }
        const hash = this.hashes.get(issue) ?? createHash('sha256');
        hash.update(`${attachmentId}\n`);
        this.hashes.set(issue, hash);
    }

    summarize(backlog: ConsistencyBacklog): {
        summary: ConsistencySummary;
        fingerprint: string | null;
    } {
        const issues = {} as ConsistencySummary['issues'];
        const idHashes: Record<string, string> = {};
        for (const issue of CONSISTENCY_ISSUES) {
            issues[issue] = {
                count: this.counts.get(issue) ?? 0,
                sampleIds: [...(this.samples.get(issue) ?? [])],
            };
            idHashes[issue] = this.hashes.get(issue)?.copy().digest('hex') ?? '';
        }
        const summary: ConsistencySummary = {
            issues,
            unknownKeys: this.unknownKeys,
            unverifiedReady: this.unverifiedReady,
            backlog,
            checkedObjects: this.checkedObjects,
            checkedReadyRows: this.checkedReadyRows,
        };
        if (!hasAnomaly(summary)) {
            return { summary, fingerprint: null };
        }
        // 점검한 개수는 지문에 넣지 않는다. 파일이 늘어도 불일치가 같으면 다시 알리지 않는다.
        const fingerprint = createHash('sha256')
            .update(
                JSON.stringify({
                    counts: CONSISTENCY_ISSUES.map((issue) => issues[issue].count),
                    idHashes: CONSISTENCY_ISSUES.map((issue) => idHashes[issue]),
                    unknownKeys: summary.unknownKeys,
                    unverifiedReady: summary.unverifiedReady,
                    backlog: [
                        backlog.stalePending,
                        backlog.overdueDeletion,
                        backlog.failingDeletion,
                    ],
                })
            )
            .digest('hex');
        return { summary, fingerprint };
    }
}

export function hasAnomaly(summary: ConsistencySummary): boolean {
    return (
        CONSISTENCY_ISSUES.some((issue) => summary.issues[issue].count > 0) ||
        summary.unknownKeys > 0 ||
        summary.unverifiedReady > 0 ||
        summary.backlog.stalePending > 0 ||
        summary.backlog.overdueDeletion > 0 ||
        summary.backlog.failingDeletion > 0
    );
}

/** 불일치 알림 본문. 첨부 id 샘플만 넣고 파일명·URL·버킷 이름·사용자 ID는 넣지 않는다. */
export function describeSummary(summary: ConsistencySummary): string[] {
    const lines: string[] = [];
    for (const issue of CONSISTENCY_ISSUES) {
        const { count, sampleIds } = summary.issues[issue];
        if (count === 0) continue;
        const more = count > sampleIds.length ? ' 외' : '';
        lines.push(
            `${CONSISTENCY_ISSUE_LABELS[issue]}: ${count}건 (예: ${sampleIds.join(', ')}${more})`
        );
    }
    if (summary.unverifiedReady > 0) {
        lines.push(`다시 확인하지 못한 READY 불일치 후보: ${summary.unverifiedReady}건`);
    }
    if (summary.unknownKeys > 0) {
        lines.push(`attachments/ 아래 형식이 다른 객체: ${summary.unknownKeys}건`);
    }
    const { stalePending, overdueDeletion, failingDeletion } = summary.backlog;
    if (stalePending > 0) lines.push(`업로드 기한이 1시간 넘게 지난 PENDING: ${stalePending}건`);
    if (overdueDeletion > 0) {
        lines.push(`삭제 차례가 1시간 넘게 지난 DELETE_PENDING: ${overdueDeletion}건`);
    }
    if (failingDeletion > 0)
        lines.push(`GCS 삭제가 계속 실패하는 DELETE_PENDING: ${failingDeletion}건`);
    return lines;
}

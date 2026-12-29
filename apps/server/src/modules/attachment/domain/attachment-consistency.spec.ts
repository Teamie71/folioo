import {
    attachmentIdOf,
    ConsistencyIssue,
    ConsistencyTally,
    describeSummary,
    hasAnomaly,
} from './attachment-consistency';

const NO_BACKLOG = { stalePending: 0, overdueDeletion: 0, failingDeletion: 0 };
const id = (n: number) => `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('첨부 불일치 판정 (FO-192)', () => {
    describe('attachmentIdOf', () => {
        it('attachments/{소문자 uuid}에서 id를 꺼낸다', () => {
            expect(attachmentIdOf(`attachments/${id(1)}`)).toBe(id(1));
        });

        it.each([
            'attachments/',
            'attachments/report.pdf',
            `attachments/${id(1).toUpperCase()}`,
            `attachments/${id(1)}/x`,
            `other/${id(1)}`,
        ])('형식이 다르면 null: %s', (name) => {
            expect(attachmentIdOf(name)).toBeNull();
        });
    });

    describe('ConsistencyTally', () => {
        it('불일치가 없으면 지문이 null이다', () => {
            const tally = new ConsistencyTally();
            tally.checkedObjects = 3;
            const { summary, fingerprint } = tally.summarize(NO_BACKLOG);
            expect(fingerprint).toBeNull();
            expect(hasAnomaly(summary)).toBe(false);
            expect(summary.checkedObjects).toBe(3);
        });

        it('샘플은 유형별 5개까지만 남기고 건수는 모두 센다', () => {
            const tally = new ConsistencyTally();
            for (let n = 1; n <= 7; n++) tally.add(ConsistencyIssue.ORPHAN, id(n));
            const { summary } = tally.summarize(NO_BACKLOG);
            expect(summary.issues.ORPHAN).toEqual({
                count: 7,
                sampleIds: [id(1), id(2), id(3), id(4), id(5)],
            });
            expect(summary.issues.READY_MISSING).toEqual({ count: 0, sampleIds: [] });
        });

        it('같은 불일치면 지문이 같고, id 집합이나 건수가 바뀌면 지문도 바뀐다', () => {
            const run = (ids: number[], issue = ConsistencyIssue.READY_MISSING, checked = 10) => {
                const tally = new ConsistencyTally();
                tally.checkedObjects = checked;
                ids.forEach((n) => tally.add(issue, id(n)));
                return tally.summarize(NO_BACKLOG).fingerprint;
            };
            expect(run([1, 2])).toBe(run([1, 2], ConsistencyIssue.READY_MISSING, 999));
            expect(run([1, 2])).not.toBe(run([1, 3]));
            expect(run([1, 2])).not.toBe(run([1, 2, 3]));
            expect(run([1, 2])).not.toBe(run([1, 2], ConsistencyIssue.ORPHAN));
        });

        it('정체 건수만 있어도 불일치로 본다', () => {
            const { fingerprint } = new ConsistencyTally().summarize({
                ...NO_BACKLOG,
                overdueDeletion: 1,
            });
            expect(fingerprint).not.toBeNull();
        });
    });

    it('알림 본문에는 건수와 id 샘플만 넣는다', () => {
        const tally = new ConsistencyTally();
        for (let n = 1; n <= 6; n++) tally.add(ConsistencyIssue.ORPHAN, id(n));
        tally.add(ConsistencyIssue.GENERATION_MISMATCH, id(9));
        tally.unknownKeys = 2;
        const { summary } = tally.summarize({
            stalePending: 1,
            overdueDeletion: 0,
            failingDeletion: 3,
        });

        expect(describeSummary(summary)).toEqual([
            `GCS에만 있는 파일(DB 행 없음): 6건 (예: ${id(1)}, ${id(2)}, ${id(3)}, ${id(4)}, ${id(5)} 외)`,
            `generation이 다른 READY 파일: 1건 (예: ${id(9)})`,
            'attachments/ 아래 형식이 다른 객체: 2건',
            '업로드 기한이 1시간 넘게 지난 PENDING: 1건',
            'GCS 삭제가 계속 실패하는 DELETE_PENDING: 3건',
        ]);
    });
});

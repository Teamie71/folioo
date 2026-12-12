const commitHooks: Array<() => void> = [];
jest.mock('typeorm-transactional', () => ({
    Transactional: () => () => undefined,
    runOnTransactionCommit: (hook: () => void) => commitHooks.push(hook),
}));
import { AiRequestCancelDeliveryService } from './ai-request-cancel-delivery.service';
import { AiRequestCancelService } from './ai-request-cancel.service';
import { AiRelayPort } from 'src/common/ports/ai-relay.port';
import {
    AiRequestCancelEventRepository,
    ClaimedCancelEvent,
} from '../../infrastructure/repositories/ai-request-cancel-event.repository';
import { AiExperienceSessionRepository } from '../../infrastructure/repositories/ai-experience-session.repository';
import { AiExperienceRequestStatus } from '../../domain/enums/ai-experience-request-status.enum';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { AI_CANCEL_PATH, cancelRetryDelayMs } from '../../domain/ai-request-cancel-policy';

/**
 * FO-235: 활동 삭제 시 AI 요청 중단 통지 전송·재전송과 늦은 commit 차단.
 */
describe('AiRequestCancelDeliveryService', () => {
    const event = (extra: Partial<ClaimedCancelEvent> = {}): ClaimedCancelEvent => ({
        eventId: 'e1',
        userId: 7,
        requestId: 'r1',
        sessionId: 's1',
        blockId: '200',
        reason: 'activity_deleted',
        attempts: 0,
        createdAt: new Date(),
        ...extra,
    });

    function setup(claimed: ClaimedCancelEvent[], respond: () => Promise<{ status: number }>) {
        // 한 번에 하나씩 가져간다.
        const queue = [...claimed];
        const repository = {
            claimDue: jest.fn(() => Promise.resolve(queue.length > 0 ? [queue.shift()] : [])),
            markDelivered: jest.fn(),
            markRetry: jest.fn(),
            markGaveUp: jest.fn(),
        };
        const relay = { postJson: jest.fn(respond), getJson: jest.fn() };
        const service = new AiRequestCancelDeliveryService(
            repository as unknown as AiRequestCancelEventRepository,
            relay as unknown as AiRelayPort
        );
        return { service, repository, relay };
    }

    it('스펙 본문으로 보내고 202면 전달 완료', async () => {
        const { service, repository, relay } = setup([event()], () =>
            Promise.resolve({ status: 202 })
        );

        const result = await service.deliver();

        expect(relay.postJson).toHaveBeenCalledWith(
            expect.objectContaining({
                path: AI_CANCEL_PATH,
                returnHttpErrors: true,
                body: {
                    event_id: 'e1',
                    user_id: '7',
                    activity_id: '200',
                    session_id: 's1',
                    request_id: 'r1',
                    reason: 'activity_deleted',
                },
            })
        );
        expect(repository.markDelivered).toHaveBeenCalledWith('e1');
        expect(result.DELIVERED).toBe(1);
    });

    it.each([404, 429, 503])('%i은 같은 통지를 늦춰서 다시 보낸다', async (status) => {
        const { service, repository } = setup([event({ attempts: 2 })], () =>
            Promise.resolve({ status })
        );

        await service.deliver();

        expect(repository.markRetry).toHaveBeenCalledWith(
            'e1',
            cancelRetryDelayMs(3),
            `HTTP ${status}`
        );
        expect(repository.markGaveUp).not.toHaveBeenCalled();
    });

    it('시간 초과·연결 실패도 다시 보낸다', async () => {
        const { service, repository } = setup([event()], () =>
            Promise.reject(new Error('timeout'))
        );

        await service.deliver();

        expect(repository.markRetry).toHaveBeenCalledWith(
            'e1',
            cancelRetryDelayMs(1),
            'request failed (timeout or network)'
        );
    });

    it.each([401, 409, 422])('%i은 다시 보내도 같으므로 포기한다', async (status) => {
        const { service, repository } = setup([event()], () => Promise.resolve({ status }));

        const result = await service.deliver();

        expect(repository.markGaveUp).toHaveBeenCalledWith('e1', `HTTP ${status}`);
        expect(repository.markRetry).not.toHaveBeenCalled();
        expect(result.GAVE_UP).toBe(1);
    });

    it('처음 기록하고 24시간이 지났으면 보내지 않고 포기한다', async () => {
        const { service, repository, relay } = setup(
            [event({ createdAt: new Date(Date.now() - 24 * 60 * 60_000 - 1) })],
            () => Promise.resolve({ status: 202 })
        );

        await service.deliver();

        expect(relay.postJson).not.toHaveBeenCalled();
        expect(repository.markGaveUp).toHaveBeenCalledWith('e1', 'expired after 24h');
    });

    it('재전송 시각은 24시간이 되는 시각을 넘기지 않는다', async () => {
        const remainingMs = 60_000;
        const { service, repository } = setup(
            [
                event({
                    attempts: 20,
                    createdAt: new Date(Date.now() - 24 * 60 * 60_000 + remainingMs),
                }),
            ],
            () => Promise.resolve({ status: 503 })
        );

        await service.deliver();

        const [, delayMs] = repository.markRetry.mock.calls[0] as [string, number];
        expect(delayMs).toBeLessThanOrEqual(remainingMs);
        expect(delayMs).toBeGreaterThan(0);
    });

    it('통지는 하나씩 가져가 보내고, 한 번 실행에 최대 50건', async () => {
        const many = Array.from({ length: 60 }, (_, i) => event({ eventId: `e${i}` }));
        const { service, repository, relay } = setup(many, () => Promise.resolve({ status: 202 }));

        const result = await service.deliver();

        expect(result.DELIVERED).toBe(50);
        expect(relay.postJson).toHaveBeenCalledTimes(50);
        expect(repository.claimDue).toHaveBeenCalledTimes(50);
        for (const [limit] of repository.claimDue.mock.calls as unknown as [number][]) {
            expect(limit).toBe(1);
        }
    });

    it('재전송 간격은 10초부터 2배씩, 최대 1시간', () => {
        expect([1, 2, 3, 4].map(cancelRetryDelayMs)).toEqual([10_000, 20_000, 40_000, 80_000]);
        expect(cancelRetryDelayMs(20)).toBe(60 * 60_000);
    });

    it('활동 삭제가 커밋되면 그 통지만 바로 보낸다', async () => {
        commitHooks.length = 0;
        const { service, repository } = setup([], () => Promise.resolve({ status: 202 }));

        service.scheduleAfterCommit([]);
        expect(commitHooks).toHaveLength(0);

        service.scheduleAfterCommit(['e1', 'e2']);
        expect(repository.claimDue).not.toHaveBeenCalled();
        commitHooks[0]();
        await Promise.resolve();

        expect(repository.claimDue).toHaveBeenCalledWith(1, expect.any(Number), ['e1', 'e2']);
    });
});

describe('AiRequestCancelService.assertCommitAllowed', () => {
    function setup(hasCancelEvent: boolean, outcome: unknown) {
        const service = new AiRequestCancelService(
            {
                existsByUserIdAndRequestId: jest.fn().mockResolvedValue(hasCancelEvent),
            } as unknown as AiRequestCancelEventRepository,
            {
                findRequestOutcome: jest.fn().mockResolvedValue(outcome),
            } as unknown as AiExperienceSessionRepository
        );
        return service;
    }
    const ended = (code: string) => ({
        response: {
            errorCode: ErrorCode.EXPERIENCE_MAP_REQUEST_ENDED,
            details: expect.objectContaining({ item_id: null, code, recovery: 'stop' }) as unknown,
        },
    });

    it('활동 삭제로 중단 기록이 있으면 ACTIVITY_DELETED', async () => {
        await expect(setup(true, null).assertCommitAllowed(1, 'r1')).rejects.toMatchObject(
            ended('ACTIVITY_DELETED')
        );
    });

    it('사용자가 중지한 요청이면 REQUEST_CANCELLED', async () => {
        const outcome = { status: AiExperienceRequestStatus.FAILED, errorCode: 'cancelled' };
        await expect(setup(false, outcome).assertCommitAllowed(1, 'r1')).rejects.toMatchObject(
            ended('REQUEST_CANCELLED')
        );
    });

    it.each([
        ['진행 중', { status: AiExperienceRequestStatus.RUNNING, errorCode: null }],
        ['다른 이유로 실패', { status: AiExperienceRequestStatus.FAILED, errorCode: 'llm_error' }],
        ['요청 기록 없음(예전 클라이언트·테스트)', null],
    ])('%s이면 통과한다', async (_case, outcome) => {
        await expect(setup(false, outcome).assertCommitAllowed(1, 'r1')).resolves.toBeUndefined();
    });
});

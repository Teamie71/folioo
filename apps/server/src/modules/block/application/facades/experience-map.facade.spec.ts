const transactionalOptions: unknown[] = [];
jest.mock('typeorm-transactional', () => ({
    IsolationLevel: { REPEATABLE_READ: 'REPEATABLE READ' },
    Transactional: (options?: unknown) => {
        transactionalOptions.push(options);
        return () => undefined;
    },
}));
import { ExperienceMapFacade } from './experience-map.facade';
import { BlockService } from '../services/block.service';
import { ExperienceMapService } from '../services/experience-map.service';
import { ExperienceMetaService } from '../services/experience-meta.service';
import { AiActivityCommitLogService } from '../services/ai-activity-commit-log.service';
import { BlockCommitService } from '../services/block-commit.service';
import { AiCommitRequestRepository } from '../../infrastructure/repositories/ai-commit-request.repository';
import { AiExperienceSessionService } from '../services/ai-experience-session.service';
import { AiRequestCancelService } from '../services/ai-request-cancel.service';
import { AiRequestCancelDeliveryService } from '../services/ai-request-cancel-delivery.service';
import { AiExperienceSessionRepository } from '../../infrastructure/repositories/ai-experience-session.repository';
import { ExperienceMapRepository } from '../../infrastructure/repositories/experience-map.repository';
import { ExperienceMetaRepository } from '../../infrastructure/repositories/experience-meta.repository';
import { BlockRepository } from '../../infrastructure/repositories/block.repository';
import { AiRelayPort } from 'src/common/ports/ai-relay.port';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { BlockKind } from '../../domain/enums/block-kind.enum';
import { CommitItemAction, CommitReqDTO } from '../dtos/experience-map-commit.dto';

/**
 * 맵 쓰기 경로마다 어떤 활동의 버전을 올리는지와, 수동 편집도 experience_map을 잠그는지 확인한다 (FO-219).
 * AI commit·revert는 활동 버전으로 검사하고 활동별 되돌리기 기록을 쓴다 (FO-234).
 */
describe('ExperienceMapFacade activity version', () => {
    let calls: string[];
    let blockService: Record<string, jest.Mock>;
    let mapRepository: Record<string, jest.Mock>;
    let mapService: ExperienceMapService;
    let metaRepository: Record<string, jest.Mock>;
    let metaBlockRepository: Record<string, jest.Mock>;
    let metaService: ExperienceMetaService;
    let commitLogService: Record<string, jest.Mock>;
    let blockCommitService: Record<string, jest.Mock>;
    let commitRequestRepository: Record<string, jest.Mock>;
    let sessionRepository: Record<string, jest.Mock>;
    let cancelService: Record<string, jest.Mock>;
    let cancelDeliveryService: Record<string, jest.Mock>;
    let facade: ExperienceMapFacade;
    const experienceMap = { userId: 1, mapVersion: '7' };
    const block = {
        id: '30',
        parentId: '20',
        level: 3,
        kind: BlockKind.CONTENT,
        position: 0,
        content: null,
        placeholder: null,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    beforeEach(() => {
        calls = [];
        blockService = {
            getOrCreateRootBlock: jest.fn(),
            createBlock: jest.fn(() => {
                calls.push('createBlock');
                return Promise.resolve(block);
            }),
            updateContent: jest.fn().mockResolvedValue(block),
            deleteBlock: jest.fn(() => calls.push('deleteBlock')),
            findExperience: jest.fn().mockResolvedValue(null),
            moveBlock: jest.fn(() => {
                calls.push('moveBlock');
                return Promise.resolve(block);
            }),
            resolveActivityIds: jest.fn(() => {
                calls.push('resolveActivityIds');
                return Promise.resolve(['20']);
            }),
            resolveActivityIdsForMove: jest.fn(() => {
                calls.push('resolveActivityIdsForMove');
                return Promise.resolve(['20', '40']);
            }),
            getTreeByUserId: jest.fn().mockResolvedValue([]),
            deleteByIds: jest.fn(() => calls.push('deleteCreated')),
            restoreDeleted: jest.fn(() => calls.push('restoreDeleted')),
            restoreContent: jest.fn(() => calls.push('restoreContent')),
            restoreMoves: jest.fn(() => calls.push('restoreMoves')),
            restoreSiblingOrder: jest.fn(() => calls.push('restoreSiblingOrder')),
        };
        // 버전 검사는 서비스에 있으므로 실제 서비스에 가짜 저장소를 붙여 검사까지 확인한다.
        mapRepository = {
            insertIfAbsent: jest.fn(),
            findByUserIdForUpdate: jest.fn(() => {
                calls.push('lockMap');
                return Promise.resolve({ ...experienceMap });
            }),
            findByUserId: jest.fn(() => Promise.resolve({ ...experienceMap })),
            save: jest.fn((map: unknown) => Promise.resolve(map)),
        };
        mapService = new ExperienceMapService(mapRepository as unknown as ExperienceMapRepository);
        metaRepository = {
            incrementActivityVersions: jest.fn((ids: string[]) => {
                calls.push(`bump:${ids.join(',')}`);
                return Promise.resolve();
            }),
            findAllByBlockIds: jest
                .fn()
                .mockResolvedValue([{ blockId: '20', activityVersion: '3' }]),
        };
        metaBlockRepository = {
            findByIdAndUserId: jest
                .fn()
                .mockResolvedValue({ id: '20', kind: BlockKind.EXPERIENCE }),
        };
        metaService = new ExperienceMetaService(
            metaRepository as unknown as ExperienceMetaRepository,
            metaBlockRepository as unknown as BlockRepository
        );
        commitLogService = {
            discardByActivityIds: jest.fn(),
            record: jest.fn(),
            findRevertibleOrThrow: jest.fn().mockResolvedValue({
                blockId: '20',
                requestId: 'r1',
                committedVersion: '5',
                committedActivityVersion: '3',
                createdBlockIds: ['31'],
                updatedBlocks: { '32': 'old' },
                deletedBlocks: {
                    blocks: [{ id: '33', parentId: '30' }],
                    siblingOrderByParentId: {},
                },
                movedBlocks: {
                    moves: [{ id: '34', fromParentId: '30', fromLevel: 4 }],
                    siblingOrderByParentId: { '30': ['34'] },
                },
            }),
        };
        blockCommitService = {
            execute: jest.fn().mockResolvedValue({
                applied: [],
                createdBlockIds: [],
                updatedBlocksPreviousContent: {},
                deletedBlocks: null,
                movedBlocks: null,
                experienceId: '20',
            }),
        };
        commitRequestRepository = {
            findByUserIdAndRequestId: jest.fn().mockResolvedValue(null),
            save: jest.fn(),
        };
        sessionRepository = {
            findRequestActivityId: jest.fn().mockResolvedValue('20'),
            findRunningActivityIds: jest.fn().mockResolvedValue([]),
        };
        cancelService = {
            recordForActivityDeletion: jest.fn(() => {
                calls.push('recordCancel');
                return Promise.resolve(['e1']);
            }),
            assertCommitAllowed: jest.fn(() => {
                calls.push('assertCommitAllowed');
                return Promise.resolve();
            }),
        };
        cancelDeliveryService = { scheduleAfterCommit: jest.fn() };
        facade = new ExperienceMapFacade(
            blockService as unknown as BlockService,
            mapService,
            metaService,
            commitLogService as unknown as AiActivityCommitLogService,
            blockCommitService as unknown as BlockCommitService,
            commitRequestRepository as unknown as AiCommitRequestRepository,
            new AiExperienceSessionService(
                sessionRepository as unknown as AiExperienceSessionRepository,
                {} as AiRelayPort
            ),
            cancelService as unknown as AiRequestCancelService,
            cancelDeliveryService as unknown as AiRequestCancelDeliveryService
        );
    });

    it('맵 조회의 읽기는 REPEATABLE READ 트랜잭션에서 한다', () => {
        expect(transactionalOptions).toContainEqual({ isolationLevel: 'REPEATABLE READ' });
    });

    it('맵 조회는 초기 데이터를 먼저 만든 뒤 트리·메타·버전을 읽는다', async () => {
        const getOrCreate = jest.spyOn(mapService, 'getOrCreate');
        metaRepository.findAllByBlockIds.mockResolvedValue([]);
        commitLogService.findRevertibleByActivityId = jest.fn().mockResolvedValue(new Map());

        const res = await facade.getMap(1);

        expect(res.mapVersion).toBe('7');
        expect(blockService.getOrCreateRootBlock).toHaveBeenCalled();
        expect(getOrCreate).toHaveBeenCalledTimes(2);
    });

    it('블록 생성은 맵을 잠근 뒤 부모가 속한 활동의 버전을 올린다', async () => {
        await facade.createBlock(1, {
            kind: BlockKind.CONTENT,
            parentId: '25',
            expectedMapVersion: '7',
        });

        expect(calls).toEqual(['lockMap', 'resolveActivityIds', 'createBlock', 'bump:20']);
        expect(blockService.resolveActivityIds).toHaveBeenCalledWith(1, ['25']);
        expect(mapRepository.save).toHaveBeenCalledTimes(1);
    });

    it('내용 수정은 수정한 블록이 속한 활동의 버전을 올린다', async () => {
        await facade.updateBlockContent(1, '30', { content: '새 내용', expectedMapVersion: '7' });

        expect(blockService.resolveActivityIds).toHaveBeenCalledWith(1, ['30']);
        expect(metaRepository.incrementActivityVersions).toHaveBeenCalledWith(['20']);
        expect(calls[0]).toBe('lockMap');
    });

    it('삭제는 지우기 전에 활동을 찾아 둔다', async () => {
        await facade.deleteBlock(1, '30', { expectedMapVersion: '7' });

        expect(calls).toEqual(['lockMap', 'resolveActivityIds', 'deleteBlock', 'bump:20']);
        expect(cancelService.recordForActivityDeletion).not.toHaveBeenCalled();
        expect(cancelDeliveryService.scheduleAfterCommit).toHaveBeenCalledWith([]);
    });

    it('활동 자체를 지우면 삭제 전에 중단 통지를 기록하고 커밋 뒤 전송을 예약한다', async () => {
        blockService.findExperience.mockResolvedValue({ id: '20', kind: BlockKind.EXPERIENCE });

        await facade.deleteBlock(1, '20', { expectedMapVersion: '7' });

        expect(calls).toEqual([
            'lockMap',
            'resolveActivityIds',
            'recordCancel',
            'deleteBlock',
            'bump:20',
        ]);
        expect(cancelService.recordForActivityDeletion).toHaveBeenCalledWith(1, '20');
        expect(cancelDeliveryService.scheduleAfterCommit).toHaveBeenCalledWith(['e1']);
    });

    it('commit은 맵을 잠근 직후 버전 검사보다 먼저 삭제·취소된 요청인지 확인한다', async () => {
        await facade.commit(commitDto({ activity_id: '20', base_activity_version: 3 }));

        expect(calls.slice(0, 2)).toEqual(['lockMap', 'assertCommitAllowed']);
        expect(cancelService.assertCommitAllowed).toHaveBeenCalledWith(
            1,
            '550e8400-e29b-41d4-a716-446655440000'
        );
    });

    it('삭제·취소된 요청의 commit은 저장하지 않는다', async () => {
        cancelService.assertCommitAllowed.mockRejectedValue(new Error('ended'));

        await expect(facade.commit(commitDto())).rejects.toThrow('ended');
        expect(blockCommitService.execute).not.toHaveBeenCalled();
    });

    it('이동은 원래 활동과 도착 활동의 버전을 함께 올린다', async () => {
        await facade.moveBlock(1, '30', { parentId: '41', position: 0, expectedMapVersion: '7' });

        expect(blockService.resolveActivityIdsForMove).toHaveBeenCalledWith('30', 1, '41');
        expect(calls).toEqual(['lockMap', 'resolveActivityIdsForMove', 'moveBlock', 'bump:20,40']);
    });

    it('수동 편집은 그 활동의 되돌리기 기록만 지운다', async () => {
        await facade.updateBlockContent(1, '30', { content: '새 내용', expectedMapVersion: '7' });

        expect(commitLogService.discardByActivityIds).toHaveBeenCalledWith(['20']);
    });

    it('활동 하나만 바꾸는 편집은 맵 버전이 달라도 활동 버전이 같으면 저장한다', async () => {
        await facade.updateBlockContent(1, '30', {
            content: '새 내용',
            expectedMapVersion: '6',
            expectedActivityId: '20',
            expectedActivityVersion: '3',
        });

        expect(blockService.updateContent).toHaveBeenCalled();
        expect(metaRepository.incrementActivityVersions).toHaveBeenCalledWith(['20']);
    });

    it('활동 버전이 다르면 바꾸기 전에 ACTIVITY_VERSION_CONFLICT', async () => {
        await expect(
            facade.updateBlockContent(1, '30', {
                content: '새 내용',
                expectedMapVersion: '7',
                expectedActivityId: '20',
                expectedActivityVersion: '2',
            })
        ).rejects.toMatchObject({
            response: {
                errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT,
                details: {
                    activityId: '20',
                    currentActivityVersion: '3',
                    expectedActivityVersion: '2',
                },
            },
        });
        expect(blockService.updateContent).not.toHaveBeenCalled();
        expect(mapRepository.save).not.toHaveBeenCalled();
    });

    it('대상이 다른 활동으로 옮겨졌으면 활동 버전이 같아도 맵 버전으로 검사한다', async () => {
        await expect(
            facade.updateBlockContent(1, '30', {
                content: '새 내용',
                expectedMapVersion: '6',
                expectedActivityId: '40',
                expectedActivityVersion: '3',
            })
        ).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT },
        });
        expect(metaRepository.findAllByBlockIds).not.toHaveBeenCalled();
        expect(blockService.updateContent).not.toHaveBeenCalled();
    });

    it('활동 버전 없이 보내면 기존처럼 맵 버전으로 검사한다', async () => {
        await expect(
            facade.updateBlockContent(1, '30', { content: '새 내용', expectedMapVersion: '6' })
        ).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT },
        });
        expect(metaRepository.findAllByBlockIds).not.toHaveBeenCalled();
    });

    it('활동 밖 편집은 활동 버전을 보내도 맵 버전으로 검사한다', async () => {
        blockService.resolveActivityIds.mockResolvedValue([]);

        await expect(
            facade.createBlock(1, {
                kind: BlockKind.GROUP,
                expectedMapVersion: '6',
                expectedActivityId: '20',
                expectedActivityVersion: '3',
            })
        ).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT },
        });
        expect(blockService.createBlock).not.toHaveBeenCalled();
    });

    it('두 활동에 걸친 이동은 활동 버전을 보내도 맵 버전으로 검사한다', async () => {
        await expect(
            facade.moveBlock(1, '30', {
                parentId: '41',
                position: 0,
                expectedMapVersion: '6',
                expectedActivityId: '20',
                expectedActivityVersion: '3',
            })
        ).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT },
        });
        expect(blockService.moveBlock).not.toHaveBeenCalled();
    });

    it('같은 활동 안의 이동은 활동 버전으로 검사한다', async () => {
        blockService.resolveActivityIdsForMove.mockResolvedValue(['20']);

        await facade.moveBlock(1, '30', {
            parentId: '35',
            position: 0,
            expectedMapVersion: '6',
            expectedActivityId: '20',
            expectedActivityVersion: '3',
        });

        expect(blockService.moveBlock).toHaveBeenCalled();
    });

    it('활동 자체 삭제는 그 활동의 버전으로 검사한다', async () => {
        blockService.findExperience.mockResolvedValue({ id: '20', kind: BlockKind.EXPERIENCE });

        await expect(
            facade.deleteBlock(1, '20', {
                expectedMapVersion: '7',
                expectedActivityId: '20',
                expectedActivityVersion: '2',
            })
        ).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT },
        });
        expect(cancelService.recordForActivityDeletion).not.toHaveBeenCalled();
        expect(blockService.deleteBlock).not.toHaveBeenCalled();
    });

    describe('에이전트가 실행 중인 활동의 직접 편집 차단 (FO-230)', () => {
        const aiRunning = {
            response: {
                errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_AI_RUNNING,
                details: { runningActivityIds: ['20'] },
            },
        };

        beforeEach(() => {
            sessionRepository.findRunningActivityIds.mockResolvedValue(['20']);
        });

        it('블록 생성을 막는다', async () => {
            await expect(
                facade.createBlock(1, {
                    kind: BlockKind.CONTENT,
                    parentId: '25',
                    expectedMapVersion: '7',
                })
            ).rejects.toMatchObject(aiRunning);
            expect(sessionRepository.findRunningActivityIds).toHaveBeenCalledWith(1, ['20']);
            expect(blockService.createBlock).not.toHaveBeenCalled();
        });

        it('내용 수정을 버전 검사보다 먼저 막는다', async () => {
            await expect(
                facade.updateBlockContent(1, '30', { content: '새 내용', expectedMapVersion: '6' })
            ).rejects.toMatchObject(aiRunning);
            expect(blockService.updateContent).not.toHaveBeenCalled();
            expect(mapRepository.save).not.toHaveBeenCalled();
        });

        it('이동은 원래 활동과 도착 활동을 함께 확인한다', async () => {
            await expect(
                facade.moveBlock(1, '30', { parentId: '41', position: 0, expectedMapVersion: '7' })
            ).rejects.toMatchObject(aiRunning);
            expect(sessionRepository.findRunningActivityIds).toHaveBeenCalledWith(1, ['20', '40']);
            expect(blockService.moveBlock).not.toHaveBeenCalled();
        });

        it('활동 안 블록 삭제를 막는다', async () => {
            await expect(
                facade.deleteBlock(1, '30', { expectedMapVersion: '7' })
            ).rejects.toMatchObject(aiRunning);
            expect(blockService.deleteBlock).not.toHaveBeenCalled();
        });

        it('활동 자체 삭제는 막지 않고 AI 요청 중단을 기록한다', async () => {
            blockService.findExperience.mockResolvedValue({ id: '20', kind: BlockKind.EXPERIENCE });

            await facade.deleteBlock(1, '20', { expectedMapVersion: '7' });

            expect(sessionRepository.findRunningActivityIds).not.toHaveBeenCalled();
            expect(cancelService.recordForActivityDeletion).toHaveBeenCalledWith(1, '20');
            expect(blockService.deleteBlock).toHaveBeenCalled();
        });

        it('되돌리기를 막는다', async () => {
            await expect(facade.revert(1, 'r1', '20')).rejects.toMatchObject(aiRunning);
            expect(blockService.deleteByIds).not.toHaveBeenCalled();
            expect(blockService.restoreContent).not.toHaveBeenCalled();
        });

        it('활동 밖 편집은 실행 중인 요청을 찾지 않는다', async () => {
            blockService.resolveActivityIds.mockResolvedValue([]);
            sessionRepository.findRunningActivityIds.mockResolvedValue([]);

            await facade.createBlock(1, { kind: BlockKind.GROUP, expectedMapVersion: '7' });

            expect(sessionRepository.findRunningActivityIds).toHaveBeenCalledWith(1, []);
            expect(blockService.createBlock).toHaveBeenCalled();
        });
    });

    const commitDto = (extra: Record<string, unknown> = {}) =>
        ({
            user_id: '1',
            request_id: '550e8400-e29b-41d4-a716-446655440000',
            base_map_version: 7,
            items: [{ item_id: 'it_1', action: CommitItemAction.UPDATE, target_id: '30' }],
            ...extra,
        }) as unknown as CommitReqDTO;

    it('예전 형식 commit은 맵 버전으로 검사하고 두 버전을 올린다', async () => {
        const result = await facade.commit(commitDto());

        expect(metaRepository.incrementActivityVersions).toHaveBeenCalledWith(['20']);
        expect(blockCommitService.execute).toHaveBeenCalledWith(1, expect.any(Array), [], {
            activityId: null,
            requireExplicitRequestForDelete: false,
        });
        expect(result).toMatchObject({
            activity_id: '20',
            previous_version: 7,
            map_version: 8,
            previous_activity_version: 3,
            activity_version: 4,
        });
        expect(commitLogService.record).toHaveBeenCalledWith(
            1,
            expect.objectContaining({
                activityId: '20',
                previousActivityVersion: '3',
                committedActivityVersion: '4',
            })
        );
        expect(commitRequestRepository.save).toHaveBeenCalledWith(
            expect.objectContaining({ blockId: '20' })
        );
    });

    it('예전 형식 commit은 맵 버전이 다르면 refresh 세부 정보와 함께 409', async () => {
        await expect(facade.commit(commitDto({ base_map_version: 6 }))).rejects.toMatchObject({
            response: {
                errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT,
                details: {
                    item_id: null,
                    code: 'MAP_VERSION_CONFLICT',
                    recovery: 'refresh',
                    currentMapVersion: '7',
                },
            },
        });
    });

    it('새 형식 commit은 맵 버전이 달라도 활동 버전이 같으면 저장한다', async () => {
        const result = await facade.commit(
            commitDto({ base_map_version: 1, activity_id: '20', base_activity_version: 3 })
        );

        expect(result.activity_version).toBe(4);
        expect(blockCommitService.execute).toHaveBeenCalledWith(1, expect.any(Array), [], {
            activityId: '20',
            requireExplicitRequestForDelete: true,
        });
    });

    it('새 형식 commit은 활동 버전이 다르면 ACTIVITY_VERSION_CONFLICT', async () => {
        await expect(
            facade.commit(commitDto({ activity_id: '20', base_activity_version: 2 }))
        ).rejects.toMatchObject({
            response: {
                errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT,
                details: {
                    item_id: null,
                    code: 'ACTIVITY_VERSION_CONFLICT',
                    activity_id: '20',
                    currentActivityVersion: 3,
                    currentMapVersion: 7,
                    recovery: 'refresh',
                },
            },
        });
        expect(blockCommitService.execute).not.toHaveBeenCalled();
    });

    it('새 형식 commit은 활동이 없으면 stop', async () => {
        metaBlockRepository.findByIdAndUserId.mockResolvedValue(null);

        await expect(
            facade.commit(commitDto({ activity_id: '20', base_activity_version: 3 }))
        ).rejects.toMatchObject({
            response: {
                errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_NOT_FOUND,
                details: { code: 'ACTIVITY_NOT_FOUND', recovery: 'stop' },
            },
        });
    });

    it('explicit_request가 다른 활동의 채팅 요청이면 ask_user', async () => {
        sessionRepository.findRequestActivityId.mockResolvedValue('99');
        const items = [
            {
                item_id: 'it_1',
                action: CommitItemAction.UPDATE,
                target_id: '20',
                content: '새 활동명',
                explicit_request: { message_id: '5', quote: '이름 바꿔줘' },
            },
        ];

        await expect(
            facade.commit(commitDto({ activity_id: '20', base_activity_version: 3, items }))
        ).rejects.toMatchObject({
            response: { details: { code: 'EXPLICIT_REQUEST_UNVERIFIED', recovery: 'ask_user' } },
        });
    });

    it('같은 request_id를 다른 활동으로 다시 보내면 거절한다', async () => {
        const dto = commitDto({ activity_id: '20', base_activity_version: 3 });
        commitRequestRepository.findByUserIdAndRequestId.mockResolvedValue({
            blockId: '21',
            itemsHash: (facade as unknown as { hashItems: (i: unknown) => string }).hashItems(
                dto.items
            ),
            result: {},
        });

        await expect(facade.commit(dto)).rejects.toEqual(
            new BusinessException(ErrorCode.EXPERIENCE_MAP_REQUEST_ID_REUSED)
        );
    });

    it('되돌리기는 활동 버전만 검사하고 이동부터 순서대로 복원한다', async () => {
        const result = await facade.revert(1, 'r1', '20');

        expect(commitLogService.findRevertibleOrThrow).toHaveBeenCalledWith(1, 'r1', '20');
        expect(calls.slice(1)).toEqual([
            'restoreMoves',
            'deleteCreated',
            'restoreDeleted',
            'restoreContent',
            'restoreSiblingOrder',
            'bump:20',
        ]);
        expect(commitLogService.discardByActivityIds).toHaveBeenCalledWith(['20']);
        expect(result).toEqual({
            activity_id: '20',
            activity_version: 4,
            map_version: 8,
            reverted_request_id: 'r1',
        });
    });

    it('AI 반영 뒤 그 활동이 바뀌었으면 되돌리지 않는다', async () => {
        metaRepository.findAllByBlockIds.mockResolvedValue([
            { blockId: '20', activityVersion: '4' },
        ]);

        await expect(facade.revert(1, 'r1', '20')).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT },
        });
        expect(blockService.restoreMoves).not.toHaveBeenCalled();
    });
});

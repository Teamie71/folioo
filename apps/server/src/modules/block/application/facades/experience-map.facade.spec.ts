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
import { AiCommitLogService } from '../services/ai-commit-log.service';
import { BlockCommitService } from '../services/block-commit.service';
import { AiCommitRequestRepository } from '../../infrastructure/repositories/ai-commit-request.repository';
import { BlockKind } from '../../domain/enums/block-kind.enum';
import { CommitItemAction, CommitReqDTO } from '../dtos/experience-map-commit.dto';

/**
 * 맵 쓰기 경로마다 어떤 활동의 버전을 올리는지와, 수동 편집도 experience_map을 잠그는지 확인한다 (FO-219).
 */
describe('ExperienceMapFacade activity version', () => {
    let calls: string[];
    let blockService: Record<string, jest.Mock>;
    let mapService: Record<string, jest.Mock>;
    let metaService: Record<string, jest.Mock>;
    let commitLogService: Record<string, jest.Mock>;
    let blockCommitService: Record<string, jest.Mock>;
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
            deleteByIds: jest.fn(),
            restoreDeleted: jest.fn(),
            restoreContent: jest.fn(),
        };
        mapService = {
            getOrCreateForUpdate: jest.fn(() => {
                calls.push('lockMap');
                return Promise.resolve({ ...experienceMap });
            }),
            findForUpdateOrThrow: jest.fn(() => {
                calls.push('lockMap');
                return Promise.resolve({ ...experienceMap });
            }),
            assertVersion: jest.fn(),
            bumpVersion: jest.fn((map: { mapVersion: string }) =>
                Promise.resolve({ ...map, mapVersion: String(Number(map.mapVersion) + 1) })
            ),
        };
        metaService = {
            bumpActivityVersions: jest.fn((ids: string[]) => {
                calls.push(`bump:${ids.join(',')}`);
                return Promise.resolve();
            }),
        };
        commitLogService = {
            discardByUserId: jest.fn(),
            recordCommit: jest.fn(),
            findRevertibleOrThrow: jest.fn().mockResolvedValue({
                requestId: 'r1',
                committedVersion: '7',
                createdBlockIds: ['31'],
                updatedBlocks: { '32': 'old' },
                deletedBlocks: {
                    blocks: [{ id: '33', parentId: '30' }],
                    siblingOrderByParentId: {},
                },
            }),
        };
        blockCommitService = {
            execute: jest.fn().mockResolvedValue({
                applied: [],
                createdBlockIds: [],
                updatedBlocksPreviousContent: {},
                deletedBlocks: null,
                experienceId: '20',
            }),
        };
        facade = new ExperienceMapFacade(
            blockService as unknown as BlockService,
            mapService as unknown as ExperienceMapService,
            metaService as unknown as ExperienceMetaService,
            commitLogService as unknown as AiCommitLogService,
            blockCommitService as unknown as BlockCommitService,
            {
                findByUserIdAndRequestId: jest.fn().mockResolvedValue(null),
                save: jest.fn(),
            } as unknown as AiCommitRequestRepository
        );
    });

    it('맵 조회의 읽기는 REPEATABLE READ 트랜잭션에서 한다', () => {
        expect(transactionalOptions).toContainEqual({ isolationLevel: 'REPEATABLE READ' });
    });

    it('맵 조회는 초기 데이터를 먼저 만든 뒤 트리·메타·버전을 읽는다', async () => {
        const getOrCreate = jest.fn().mockResolvedValue({ ...experienceMap });
        mapService.getOrCreate = getOrCreate;
        mapService.tryFind = jest.fn().mockResolvedValue({ ...experienceMap });
        metaService.findAllByBlockIds = jest.fn().mockResolvedValue([]);
        commitLogService.findRevertibleRequestId = jest.fn().mockResolvedValue(null);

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

        expect(calls).toEqual(['lockMap', 'createBlock', 'resolveActivityIds', 'bump:20']);
        expect(blockService.resolveActivityIds).toHaveBeenCalledWith(1, ['25']);
        expect(mapService.bumpVersion).toHaveBeenCalledTimes(1);
    });

    it('내용 수정은 수정한 블록이 속한 활동의 버전을 올린다', async () => {
        await facade.updateBlockContent(1, '30', { content: '새 내용', expectedMapVersion: '7' });

        expect(blockService.resolveActivityIds).toHaveBeenCalledWith(1, ['30']);
        expect(metaService.bumpActivityVersions).toHaveBeenCalledWith(['20']);
        expect(calls[0]).toBe('lockMap');
    });

    it('삭제는 지우기 전에 활동을 찾아 둔다', async () => {
        await facade.deleteBlock(1, '30', '7');

        expect(calls).toEqual(['lockMap', 'resolveActivityIds', 'deleteBlock', 'bump:20']);
    });

    it('이동은 원래 활동과 도착 활동의 버전을 함께 올린다', async () => {
        await facade.moveBlock(1, '30', { parentId: '41', position: 0, expectedMapVersion: '7' });

        expect(blockService.resolveActivityIdsForMove).toHaveBeenCalledWith('30', 1, '41');
        expect(calls).toEqual(['lockMap', 'resolveActivityIdsForMove', 'moveBlock', 'bump:20,40']);
    });

    it('AI commit은 반영한 활동 하나의 버전을 올린다', async () => {
        const dto = {
            user_id: '1',
            request_id: '550e8400-e29b-41d4-a716-446655440000',
            base_map_version: 7,
            items: [{ item_id: 'it_1', action: CommitItemAction.UPDATE, target_id: '30' }],
        } as unknown as CommitReqDTO;

        const result = await facade.commit(dto);

        expect(metaService.bumpActivityVersions).toHaveBeenCalledWith(['20']);
        expect(result.map_version).toBe(8);
    });

    it('되돌리기는 복원 전에 생성·수정·삭제 블록의 활동을 찾는다', async () => {
        await facade.revert(1, 'r1');

        expect(blockService.resolveActivityIds).toHaveBeenCalledWith(1, ['31', '32', '30']);
        expect(blockService.resolveActivityIds.mock.invocationCallOrder[0]).toBeLessThan(
            blockService.deleteByIds.mock.invocationCallOrder[0]
        );
        expect(metaService.bumpActivityVersions).toHaveBeenCalledWith(['20']);
    });
});

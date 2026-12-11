import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { BlockCommitService } from './block-commit.service';
import { BlockService } from './block.service';
import { BlockRepository } from '../../infrastructure/repositories/block.repository';
import { BlockKindRepository } from '../../infrastructure/repositories/block-kind.repository';
import { ExperienceMetaRepository } from '../../infrastructure/repositories/experience-meta.repository';
import { Block } from '../../domain/block.entity';
import { BlockKind } from '../../domain/enums/block-kind.enum';
import { CommitItemAction, CommitPlacement } from '../dtos/experience-map-commit.dto';

function makeBlock(overrides: Partial<Block>): Block {
    return Object.assign(new Block(), {
        userId: 1,
        parent: null,
        position: 0,
        content: null,
        placeholder: null,
        createdAt: new Date('2026-09-01T00:00:00Z'),
        updatedAt: new Date('2026-09-01T00:00:00Z'),
        ...overrides,
    });
}

// parent_id ON DELETE CASCADE를 흉내 내는 인메모리 블록 저장소
function createFakeRepository(initial: Block[]) {
    const rows = new Map(initial.map((block) => [block.id, { ...block }]));
    const cascadeDelete = (id: string): void => {
        rows.delete(id);
        for (const row of [...rows.values()]) {
            if (row.parentId === id) cascadeDelete(row.id);
        }
    };
    let nextId = 100;
    const repository = {
        save: (block: Block) => {
            block.id ??= String(nextId++);
            rows.set(block.id, { ...block });
            return Promise.resolve(block);
        },
        saveAll: (blocks: Block[]) => {
            blocks.forEach((block) => rows.set(block.id, { ...block }));
            return Promise.resolve(blocks);
        },
        insertAll: (blocks: Block[]) => {
            blocks.forEach((block) => {
                if (block.parentId && !rows.has(block.parentId)) {
                    throw new Error(`parent block ${block.parentId} not found`);
                }
                rows.set(block.id, { ...block });
            });
            return Promise.resolve();
        },
        deleteByIds: (ids: string[]) => {
            ids.forEach(cascadeDelete);
            return Promise.resolve();
        },
        findByIdsAndUserId: (ids: string[]) =>
            Promise.resolve(
                [...rows.values()]
                    .filter((row) => ids.includes(row.id))
                    .map((row) => Object.assign(new Block(), row))
            ),
        findAllByUserId: () =>
            Promise.resolve([...rows.values()].map((row) => Object.assign(new Block(), row))),
        findAllByParentIds: (parentIds: string[]) =>
            Promise.resolve(
                [...rows.values()]
                    .filter((row) => parentIds.includes(row.parentId as string))
                    .map((row) => Object.assign(new Block(), row))
            ),
    };
    const childrenOf = (parentId: string) =>
        [...rows.values()]
            .filter((row) => row.parentId === parentId)
            .sort((a, b) => a.position - b.position)
            .map((row) => `${row.id}:${row.content}`);
    const snapshot = () => [...rows.values()].map((row) => Object.assign(new Block(), row));
    return { repository, childrenOf, snapshot };
}

describe('BlockCommitService.execute + BlockService.restoreDeleted', () => {
    const experience = makeBlock({ id: '2', parentId: '1', level: 2, kind: BlockKind.EXPERIENCE });
    const section = makeBlock({ id: '3', parentId: '2', level: 3, kind: BlockKind.SECTION_TASK });
    const a = makeBlock({
        id: '10',
        parentId: '3',
        level: 4,
        kind: BlockKind.CONTENT,
        position: 0,
        content: 'A',
    });
    const b = makeBlock({
        id: '11',
        parentId: '3',
        level: 4,
        kind: BlockKind.CONTENT,
        position: 1,
        content: 'B',
    });
    const bChild = makeBlock({
        id: '20',
        parentId: '11',
        level: 5,
        kind: BlockKind.CONTENT,
        position: 0,
        content: 'B-1',
    });
    const c = makeBlock({
        id: '12',
        parentId: '3',
        level: 4,
        kind: BlockKind.CONTENT,
        position: 2,
        content: 'C',
    });
    const root = makeBlock({
        id: '1',
        parentId: null,
        level: 1,
        kind: BlockKind.GROUP_UNCATEGORIZED,
    });

    function setup() {
        const fake = createFakeRepository([root, experience, section, a, b, bChild, c]);
        const repository = fake.repository as unknown as BlockRepository;
        const blockService = new BlockService(
            repository,
            {} as BlockKindRepository,
            {} as ExperienceMetaRepository
        );
        const commitService = new BlockCommitService(
            blockService,
            repository,
            {} as BlockKindRepository
        );
        return { fake, blockService, commitService };
    }

    it('삭제한 CONTENT 하위 트리를 같은 id·내용·순서로 복원한다', async () => {
        const { fake, blockService, commitService } = setup();

        const result = await commitService.execute(
            1,
            [
                {
                    item_id: 'u1',
                    action: CommitItemAction.UPDATE,
                    target_id: '11',
                    content: 'B수정',
                },
                { item_id: 'd1', action: CommitItemAction.DELETE, target_id: '11' },
                // 삭제 뒤 추가는 형제 position을 다시 매겨(0,1,2) 원래 position과 겹치게 만든다
                { item_id: 'a1', action: CommitItemAction.ADD, parent_id: '3', content: 'D' },
            ],
            fake.snapshot()
        );

        expect(fake.childrenOf('3')).toEqual(['10:A', '12:C', '100:D']);
        expect(result.applied.map((item) => item.action)).toEqual(['update', 'delete', 'add']);
        expect(result.deletedBlocks?.blocks.map((row) => row.id)).toEqual(['11', '20']);

        // revert 순서: 생성분 삭제 → 삭제분 복원 → 내용 복원
        await blockService.deleteByIds(result.createdBlockIds);
        await blockService.restoreDeleted(1, result.deletedBlocks!);
        expect(fake.childrenOf('3')).toEqual(['10:A', '11:B수정', '12:C']);
        expect(fake.childrenOf('11')).toEqual(['20:B-1']);
        expect(result.updatedBlocksPreviousContent).toEqual({ '11': 'B' });
    });

    it('update만 있는 커밋도 수정된 블록을 저장한다', async () => {
        const { fake, commitService } = setup();

        await commitService.execute(
            1,
            [{ item_id: 'u1', action: CommitItemAction.UPDATE, target_id: '10', content: 'A수정' }],
            fake.snapshot()
        );

        expect(fake.childrenOf('3')).toEqual(['10:A수정', '11:B', '12:C']);
    });

    it('같은 블록을 두 번 수정해도 되돌리기 기준은 커밋 이전 값이다', async () => {
        const { fake, commitService } = setup();

        const result = await commitService.execute(
            1,
            [
                { item_id: 'u1', action: CommitItemAction.UPDATE, target_id: '10', content: 'A1' },
                { item_id: 'u2', action: CommitItemAction.UPDATE, target_id: '10', content: 'A2' },
            ],
            fake.snapshot()
        );

        expect(result.updatedBlocksPreviousContent).toEqual({ '10': 'A' });
        expect(fake.childrenOf('3')).toEqual(['10:A2', '11:B', '12:C']);
    });

    it('기본 카테고리 삭제는 PROTECTED_CATEGORY·stop으로 거부한다', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [{ item_id: 'd1', action: CommitItemAction.DELETE, target_id: '3' }],
                fake.snapshot()
            )
        ).rejects.toMatchObject({
            response: {
                errorCode: ErrorCode.EXPERIENCE_MAP_PROTECTED_CATEGORY,
                details: { item_id: 'd1', code: 'PROTECTED_CATEGORY', recovery: 'stop' },
            },
        });
    });
});

/**
 * FO-234: AI가 저장할 수 있는 작업 확대(스펙 1.1~1.5)와 실패 응답, 이동 되돌리기.
 */
describe('BlockCommitService 활동 단위 작업 (FO-234)', () => {
    const explicit = { message_id: '12', quote: '사용자 요청 원문' };
    const NEW = { activityId: '2', requireExplicitRequestForDelete: true };

    // 그룹(1) > 활동(2) > [사용자 카테고리 40 > 41 > 42, 기본 카테고리 3 > (10, 11 > 20, 12)]
    // 그룹(1) > 다른 활동(5) > 기본 카테고리(6) > 60
    const tree = () => [
        makeBlock({
            id: '1',
            parentId: null,
            level: 1,
            kind: BlockKind.GROUP,
            content: '프로젝트',
        }),
        makeBlock({
            id: '2',
            parentId: '1',
            level: 2,
            kind: BlockKind.EXPERIENCE,
            content: '커머스 리뉴얼',
        }),
        makeBlock({ id: '3', parentId: '2', level: 3, kind: BlockKind.SECTION_TASK, position: 0 }),
        makeBlock({
            id: '40',
            parentId: '2',
            level: 3,
            kind: BlockKind.CONTENT,
            position: 1,
            content: '협업 경험',
        }),
        makeBlock({
            id: '41',
            parentId: '40',
            level: 4,
            kind: BlockKind.CONTENT,
            content: '회의 정리',
        }),
        makeBlock({
            id: '42',
            parentId: '41',
            level: 5,
            kind: BlockKind.CONTENT,
            content: '회의록',
        }),
        makeBlock({
            id: '10',
            parentId: '3',
            level: 4,
            kind: BlockKind.CONTENT,
            position: 0,
            content: 'A',
        }),
        makeBlock({
            id: '11',
            parentId: '3',
            level: 4,
            kind: BlockKind.CONTENT,
            position: 1,
            content: 'B',
        }),
        makeBlock({ id: '20', parentId: '11', level: 5, kind: BlockKind.CONTENT, content: 'B-1' }),
        makeBlock({
            id: '12',
            parentId: '3',
            level: 4,
            kind: BlockKind.CONTENT,
            position: 2,
            content: 'C',
        }),
        makeBlock({
            id: '5',
            parentId: '1',
            level: 2,
            kind: BlockKind.EXPERIENCE,
            position: 1,
            content: '다른 활동',
        }),
        makeBlock({ id: '6', parentId: '5', level: 3, kind: BlockKind.SECTION_TASK }),
        makeBlock({ id: '60', parentId: '6', level: 4, kind: BlockKind.CONTENT, content: 'X' }),
    ];

    function setup() {
        const fake = createFakeRepository(tree());
        const repository = fake.repository as unknown as BlockRepository;
        const blockService = new BlockService(
            repository,
            {} as BlockKindRepository,
            {} as ExperienceMetaRepository
        );
        const commitService = new BlockCommitService(
            blockService,
            repository,
            {} as BlockKindRepository
        );
        const levels = () =>
            Object.fromEntries(
                fake.snapshot().map((row) => [row.id, `${row.parentId}/${row.level}`])
            );
        return { fake, blockService, commitService, levels };
    }

    const failure = (errorCode: ErrorCode, details: Record<string, unknown>) => ({
        response: { errorCode, details: expect.objectContaining(details) as unknown },
    });

    it('1.1 활동명은 명시적 요청이 있으면 바꾸고 이전 이름을 기록한다', async () => {
        const { fake, commitService } = setup();

        const result = await commitService.execute(
            1,
            [
                {
                    item_id: 'it_1',
                    action: CommitItemAction.UPDATE,
                    target_id: '2',
                    content: '결제 개선',
                    explicit_request: explicit,
                },
            ],
            fake.snapshot(),
            NEW
        );

        expect(fake.childrenOf('1')).toEqual(['2:결제 개선', '5:다른 활동']);
        expect(result.updatedBlocksPreviousContent).toEqual({ '2': '커머스 리뉴얼' });
        expect(result.applied[0]).toMatchObject({ block_id: '2', path: '프로젝트 > 결제 개선' });
        expect(result.experienceId).toBe('2');
    });

    it('1.1 활동명 변경에 명시적 요청이 없으면 ask_user', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'it_1',
                        action: CommitItemAction.UPDATE,
                        target_id: '2',
                        content: '결제 개선',
                    },
                ],
                fake.snapshot()
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_EXPLICIT_REQUEST_REQUIRED, {
                item_id: 'it_1',
                code: 'EXPLICIT_REQUEST_REQUIRED',
                recovery: 'ask_user',
            })
        );
    });

    it('1.1 활동명이 20자를 넘으면 ask_user', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'it_1',
                        action: CommitItemAction.UPDATE,
                        target_id: '2',
                        content: '가'.repeat(21),
                        explicit_request: explicit,
                    },
                ],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.BLOCK_CONTENT_TOO_LONG, {
                code: 'NAME_LENGTH_INVALID',
                recovery: 'ask_user',
                maxLength: 20,
            })
        );
    });

    it('1.2 section_kind 없이 활동 아래 add하면 사용자 카테고리를 요청 위치에 만든다', async () => {
        const { fake, commitService } = setup();

        const result = await commitService.execute(
            1,
            [
                {
                    item_id: 'it_1',
                    action: CommitItemAction.ADD,
                    parent_id: '2',
                    content: '리더십',
                    placement: CommitPlacement.FIRST,
                },
            ],
            fake.snapshot(),
            NEW
        );

        expect(fake.childrenOf('2')).toEqual(['100:리더십', '3:null', '40:협업 경험']);
        expect(fake.snapshot().find((row) => row.id === '100')).toMatchObject({
            level: 3,
            kind: BlockKind.CONTENT,
        });
        expect(result.applied[0].path).toBe('프로젝트 > 커머스 리뉴얼 > 리더십');
    });

    it('1.2 사용자 카테고리 이름이 비어 있으면 repair', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [{ item_id: 'it_1', action: CommitItemAction.ADD, parent_id: '2' }],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(failure(ErrorCode.BLOCK_CONTENT_TOO_LONG, { recovery: 'repair' }));
    });

    it('1.2 스펙의 category_name으로 사용자 카테고리를 만든다', async () => {
        const { fake, commitService } = setup();

        await commitService.execute(
            1,
            [
                {
                    item_id: 'it_1',
                    action: CommitItemAction.ADD,
                    parent_id: '2',
                    category_name: '리더십',
                    placement: CommitPlacement.LAST,
                },
            ],
            fake.snapshot(),
            NEW
        );

        expect(fake.childrenOf('2')).toEqual(['3:null', '40:협업 경험', '100:리더십']);
    });

    it.each([
        ['content와 다르면', { parent_id: '2', category_name: '리더십', content: '협업' }],
        ['카테고리가 아닌 위치면', { parent_id: '40', category_name: '리더십' }],
    ])('1.2 category_name은 %s repair', async (_case, fields) => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [{ item_id: 'it_1', action: CommitItemAction.ADD, ...fields }],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, {
                item_id: 'it_1',
                code: 'INVALID_CATEGORY_NAME',
                recovery: 'repair',
            })
        );
    });

    it.each([
        ['대상', { action: CommitItemAction.UPDATE, target_id: '999', content: '수정' }],
        ['부모', { action: CommitItemAction.ADD, parent_id: '999', content: '새 내용' }],
    ])('%s 블록이 이 사용자의 맵에 없으면(다른 사용자·삭제) stop', async (_case, fields) => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(1, [{ item_id: 'it_1', ...fields }], fake.snapshot(), NEW)
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                item_id: 'it_1',
                code: 'INVALID_TARGET',
                recovery: 'stop',
            })
        );
    });

    it('공백뿐인 내용은 길이 초과와 구분해 CONTENT_EMPTY로 알린다', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'it_1',
                        action: CommitItemAction.ADD,
                        parent_id: '40',
                        content: '   ',
                    },
                ],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.BLOCK_CONTENT_TOO_LONG, {
                item_id: 'it_1',
                code: 'CONTENT_EMPTY',
                recovery: 'repair',
            })
        );
    });

    it('빈 after_id는 생략으로 보지 않고 INVALID_PLACEMENT로 거절한다', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'it_1',
                        action: CommitItemAction.ADD,
                        parent_id: '40',
                        content: '새 내용',
                        after_id: '',
                    },
                ],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                code: 'INVALID_PLACEMENT',
                recovery: 'repair',
            })
        );
    });

    it('applied.path: 새 형식은 그룹부터 대상 자신까지(삭제는 삭제 전 경로), 예전 형식은 활동부터 부모까지', async () => {
        const items = [
            {
                item_id: 'it_1',
                action: CommitItemAction.ADD,
                parent_id: '40',
                content: '새 내용',
            },
            {
                item_id: 'it_2',
                action: CommitItemAction.DELETE,
                target_id: '42',
                explicit_request: explicit,
            },
        ];

        const modern = setup();
        const modernResult = await modern.commitService.execute(
            1,
            items,
            modern.fake.snapshot(),
            NEW
        );
        expect(modernResult.applied.map((item) => item.path)).toEqual([
            '프로젝트 > 커머스 리뉴얼 > 협업 경험 > 새 내용',
            '프로젝트 > 커머스 리뉴얼 > 협업 경험 > 회의 정리 > 회의록',
        ]);

        const legacy = setup();
        const legacyResult = await legacy.commitService.execute(1, items, legacy.fake.snapshot());
        expect(legacyResult.applied.map((item) => item.path)).toEqual([
            '커머스 리뉴얼 > 협업 경험',
            '커머스 리뉴얼 > 협업 경험 > 회의 정리',
        ]);
    });

    it('1.3 사용자 카테고리 이름은 바꾸고, 기본 카테고리 이름 변경은 stop', async () => {
        const { fake, commitService } = setup();

        await commitService.execute(
            1,
            [
                {
                    item_id: 'it_1',
                    action: CommitItemAction.UPDATE,
                    target_id: '40',
                    content: '팀워크',
                },
            ],
            fake.snapshot(),
            NEW
        );
        expect(fake.childrenOf('2')).toEqual(['3:null', '40:팀워크']);

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'it_2',
                        action: CommitItemAction.UPDATE,
                        target_id: '3',
                        content: '업무',
                    },
                ],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_PROTECTED_CATEGORY, {
                item_id: 'it_2',
                recovery: 'stop',
            })
        );
    });

    it('1.4 사용자 카테고리를 하위 블록과 함께 삭제한다(새 형식은 명시적 요청 필수)', async () => {
        const { fake, commitService } = setup();
        const remove = { item_id: 'it_1', action: CommitItemAction.DELETE, target_id: '40' };

        await expect(
            commitService.execute(1, [remove], fake.snapshot(), NEW)
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_EXPLICIT_REQUEST_REQUIRED, { recovery: 'ask_user' })
        );

        const result = await commitService.execute(
            1,
            [{ ...remove, explicit_request: explicit }],
            fake.snapshot(),
            NEW
        );
        expect(fake.childrenOf('2')).toEqual(['3:null']);
        expect(result.deletedBlocks?.blocks.map((row) => row.id)).toEqual(['40', '41', '42']);
    });

    it('예전 형식 요청은 명시적 요청 없이 내용 블록을 삭제한다', async () => {
        const { fake, commitService } = setup();

        await commitService.execute(
            1,
            [{ item_id: 'd1', action: CommitItemAction.DELETE, target_id: '12' }],
            fake.snapshot()
        );

        expect(fake.childrenOf('3')).toEqual(['10:A', '11:B']);
    });

    it('활동 삭제·이동은 ACTIVITY_CHANGE_NOT_ALLOWED·stop', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'd1',
                        action: CommitItemAction.DELETE,
                        target_id: '2',
                        explicit_request: explicit,
                    },
                ],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                code: 'ACTIVITY_CHANGE_NOT_ALLOWED',
                recovery: 'stop',
            })
        );
    });

    it('할당된 활동 밖의 블록은 OUT_OF_ACTIVITY·stop', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [{ item_id: 'u1', action: CommitItemAction.UPDATE, target_id: '60', content: 'Y' }],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                item_id: 'u1',
                code: 'OUT_OF_ACTIVITY',
                recovery: 'stop',
            })
        );
    });

    it('1.5 블록을 하위 블록과 함께 옮기고 단계를 바꾼다', async () => {
        const { fake, commitService, levels } = setup();

        const result = await commitService.execute(
            1,
            [
                {
                    item_id: 'm1',
                    action: CommitItemAction.MOVE,
                    target_id: '41',
                    parent_id: '3',
                    placement: CommitPlacement.AFTER,
                    after_id: '10',
                    explicit_request: explicit,
                },
            ],
            fake.snapshot(),
            NEW
        );

        expect(fake.childrenOf('3')).toEqual(['10:A', '41:회의 정리', '11:B', '12:C']);
        expect(levels()).toMatchObject({ '41': '3/4', '42': '41/5' });
        expect(result.applied[0].path).toBe('프로젝트 > 커머스 리뉴얼 > 담당업무 > 회의 정리');
        expect(result.movedBlocks).toEqual({
            moves: [{ id: '41', fromParentId: '40', fromLevel: 4 }],
            siblingOrderByParentId: { '40': ['41'], '3': ['10', '11', '12'] },
        });
    });

    it('1.5 이동 후 5단계를 넘으면 MAX_DEPTH_EXCEEDED·ask_user', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'm1',
                        action: CommitItemAction.MOVE,
                        target_id: '11',
                        parent_id: '10',
                        explicit_request: explicit,
                    },
                ],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, {
                item_id: 'm1',
                code: 'MAX_DEPTH_EXCEEDED',
                reason: '지정한 위치로 이동하면 하위 블록이 6단계가 됩니다.',
                recovery: 'ask_user',
            })
        );
    });

    it('1.5 자기 하위로 이동·기본 카테고리 이동·다른 활동으로 이동은 거부한다', async () => {
        const { fake, commitService } = setup();
        const move = (target_id: string, parent_id: string) =>
            commitService.execute(
                1,
                [
                    {
                        item_id: 'm1',
                        action: CommitItemAction.MOVE,
                        target_id,
                        parent_id,
                        explicit_request: explicit,
                    },
                ],
                fake.snapshot(),
                NEW
            );

        await expect(move('40', '41')).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, { code: 'MOVE_INTO_SELF' })
        );
        await expect(move('3', '40')).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_PROTECTED_CATEGORY, { code: 'PROTECTED_CATEGORY' })
        );
        await expect(move('10', '6')).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, { code: 'OUT_OF_ACTIVITY' })
        );
    });

    it('이동한 블록의 원래 부모를 같은 요청에서 지우면 CONFLICTS_WITH_MOVE', async () => {
        const { fake, commitService } = setup();

        await expect(
            commitService.execute(
                1,
                [
                    {
                        item_id: 'm1',
                        action: CommitItemAction.MOVE,
                        target_id: '41',
                        parent_id: '3',
                        explicit_request: explicit,
                    },
                    {
                        item_id: 'd1',
                        action: CommitItemAction.DELETE,
                        target_id: '40',
                        explicit_request: explicit,
                    },
                ],
                fake.snapshot(),
                NEW
            )
        ).rejects.toMatchObject(
            failure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                item_id: 'd1',
                code: 'CONFLICTS_WITH_MOVE',
            })
        );
    });

    it('새 카테고리를 만들고 블록을 옮긴 커밋을 되돌리면 원래 트리로 돌아온다', async () => {
        const { fake, blockService, commitService, levels } = setup();
        const before = {
            order3: fake.childrenOf('3'),
            order2: fake.childrenOf('2'),
            levels: levels(),
        };

        const result = await commitService.execute(
            1,
            [
                {
                    item_id: 'a1',
                    action: CommitItemAction.ADD,
                    parent_id: '2',
                    content: '문제 사례',
                },
                {
                    item_id: 'm1',
                    action: CommitItemAction.MOVE,
                    target_id: '11',
                    parent_item_id: 'a1',
                    explicit_request: explicit,
                },
                {
                    item_id: 'm2',
                    action: CommitItemAction.MOVE,
                    target_id: '12',
                    parent_id: '3',
                    placement: CommitPlacement.FIRST,
                    explicit_request: explicit,
                },
                {
                    item_id: 'u1',
                    action: CommitItemAction.UPDATE,
                    target_id: '20',
                    content: 'B-1 수정',
                },
            ],
            fake.snapshot(),
            NEW
        );
        expect(fake.childrenOf('100')).toEqual(['11:B']);
        expect(fake.childrenOf('3')).toEqual(['12:C', '10:A']);

        // revert 순서: 이동 되돌리기 → 생성분 삭제 → 삭제분 복원 → 내용 복원 → 형제 순서
        await blockService.restoreMoves(1, result.movedBlocks!);
        await blockService.deleteByIds(result.createdBlockIds);
        await blockService.restoreContent(1, result.updatedBlocksPreviousContent);
        await blockService.restoreSiblingOrder(result.movedBlocks!.siblingOrderByParentId);

        expect(fake.childrenOf('3')).toEqual(before.order3);
        expect(fake.childrenOf('2')).toEqual(before.order2);
        expect(levels()).toEqual(before.levels);
        expect(fake.childrenOf('11')).toEqual(['20:B-1']);
    });
});

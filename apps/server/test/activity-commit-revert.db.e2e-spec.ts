import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { addTransactionalDataSource, initializeTransactionalContext } from 'typeorm-transactional';
import { User } from '../src/modules/user/domain/user.entity';
import { Experience } from '../src/modules/experience/domain/experience.entity';
import { Block } from '../src/modules/block/domain/block.entity';
import { BlockKindEntity } from '../src/modules/block/domain/block-kind.entity';
import { ExperienceMeta } from '../src/modules/block/domain/experience-meta.entity';
import { ExperienceMap } from '../src/modules/block/domain/experience-map.entity';
import { AiActivityCommitLog } from '../src/modules/block/domain/ai-activity-commit-log.entity';
import { AiCommitRequest } from '../src/modules/block/domain/ai-commit-request.entity';
import { AiExperienceSession } from '../src/modules/block/domain/ai-experience-session.entity';
import { AiExperienceRequest } from '../src/modules/block/domain/ai-experience-request.entity';
import { AiRequestCancelEvent } from '../src/modules/block/domain/ai-request-cancel-event.entity';
import { AiRequestCancelEventRepository } from '../src/modules/block/infrastructure/repositories/ai-request-cancel-event.repository';
import { AiRequestCancelService } from '../src/modules/block/application/services/ai-request-cancel.service';
import { AiRequestCancelDeliveryService } from '../src/modules/block/application/services/ai-request-cancel-delivery.service';
import { BlockRepository } from '../src/modules/block/infrastructure/repositories/block.repository';
import { BlockKindRepository } from '../src/modules/block/infrastructure/repositories/block-kind.repository';
import { ExperienceMetaRepository } from '../src/modules/block/infrastructure/repositories/experience-meta.repository';
import { ExperienceMapRepository } from '../src/modules/block/infrastructure/repositories/experience-map.repository';
import { AiActivityCommitLogRepository } from '../src/modules/block/infrastructure/repositories/ai-activity-commit-log.repository';
import { AiCommitRequestRepository } from '../src/modules/block/infrastructure/repositories/ai-commit-request.repository';
import { AiExperienceSessionService } from '../src/modules/block/application/services/ai-experience-session.service';
import { AiRelayPort } from '../src/common/ports/ai-relay.port';
import { AiExperienceSessionRepository } from '../src/modules/block/infrastructure/repositories/ai-experience-session.repository';
import { BlockService } from '../src/modules/block/application/services/block.service';
import { BlockCommitService } from '../src/modules/block/application/services/block-commit.service';
import { ExperienceMapService } from '../src/modules/block/application/services/experience-map.service';
import { ExperienceMetaService } from '../src/modules/block/application/services/experience-meta.service';
import { AiActivityCommitLogService } from '../src/modules/block/application/services/ai-activity-commit-log.service';
import { ExperienceMapFacade } from '../src/modules/block/application/facades/experience-map.facade';
import {
    CommitItemAction,
    CommitItemReqDTO,
    CommitPlacement,
    CommitReqDTO,
} from '../src/modules/block/application/dtos/experience-map-commit.dto';
import { BlockKind } from '../src/modules/block/domain/enums/block-kind.enum';
import { ErrorCode } from '../src/common/exceptions/error-code.enum';

const databaseUrl = process.env.ACTIVITY_COMMIT_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

const MIGRATIONS = [
    '20260807220000_create_block_tree_schema.sql',
    '20260820120000_create_ai_commit_request_log.sql',
    '20260821090000_add_ai_commit_request_id_index.sql',
    '20260901130000_add_block_section_unique_index.sql',
    '20260918120000_scope_ai_experience_session_per_block.sql',
    '20260918130000_add_ai_commit_log_deleted_blocks.sql',
    '20260928120000_add_ai_experience_session_last_seen_request_id.sql',
    '20260930140000_cascade_ai_experience_requests_on_session_delete.sql',
    '20261210120000_add_activity_version_schema.sql',
    '20261213120000_drop_ai_commit_log.sql',
];

/**
 * 활동 단위 AI commit·revert를 실제 PostgreSQL 스키마(블록 단계 트리거 포함)에서 확인한다 (FO-234).
 * 활동 삭제 시 AI 요청 중단 통지와 늦은 commit 차단도 함께 확인한다 (FO-235).
 * 격리된 로컬 activity_commit_test DB에서만 돈다.
 */
describeDatabase('Activity commit·revert on PostgreSQL', () => {
    let db: DataSource;
    let facade: ExperienceMapFacade;
    let blockService: BlockService;
    let cancelDelivery: AiRequestCancelDeliveryService;
    const userId = 1;
    // AI 서버 중단 API 대신 받은 요청을 기록하고 정한 상태 코드를 돌려준다.
    const relayCalls: Array<Record<string, unknown>> = [];
    let relayStatus = 202;
    let relayDelayMs = 0;

    beforeAll(async () => {
        const url = new URL(databaseUrl!);
        if (
            !['localhost', '127.0.0.1'].includes(url.hostname) ||
            url.pathname !== '/activity_commit_test'
        ) {
            throw new Error('Only an isolated local activity_commit_test database is allowed');
        }
        initializeTransactionalContext();
        db = addTransactionalDataSource(
            new DataSource({
                type: 'postgres',
                url: databaseUrl,
                entities: [
                    User,
                    Experience,
                    Block,
                    BlockKindEntity,
                    ExperienceMeta,
                    ExperienceMap,
                    AiActivityCommitLog,
                    AiCommitRequest,
                    AiExperienceSession,
                    AiExperienceRequest,
                    AiRequestCancelEvent,
                ],
                synchronize: false,
                namingStrategy: new SnakeNamingStrategy(),
            })
        );
        await db.initialize();
        await db.query('DROP SCHEMA public CASCADE');
        await db.query('CREATE SCHEMA public');
        await db.query('CREATE TABLE users (id INT PRIMARY KEY)');
        await db.query('CREATE TABLE experience (id INT PRIMARY KEY)');
        await db.query(`CREATE TYPE portfolio_source_type_enum AS ENUM ('INTERNAL', 'EXTERNAL')`);
        await db.query(
            `CREATE TYPE portfolio_status_enum AS ENUM ('not_started', 'generating', 'completed', 'failed')`
        );
        for (const file of MIGRATIONS) {
            await db.query(readFileSync(join(__dirname, '../supabase/migrations', file), 'utf8'));
        }

        const blockRepository = new BlockRepository(db.getRepository(Block));
        const metaRepository = new ExperienceMetaRepository(db.getRepository(ExperienceMeta));
        blockService = new BlockService(
            blockRepository,
            new BlockKindRepository(db.getRepository(BlockKindEntity)),
            metaRepository
        );
        const sessionRepository = new AiExperienceSessionRepository(
            db.getRepository(AiExperienceSession)
        );
        const cancelEventRepository = new AiRequestCancelEventRepository(
            db.getRepository(AiRequestCancelEvent)
        );
        cancelDelivery = new AiRequestCancelDeliveryService(cancelEventRepository, {
            postJson: async (request: { body: Record<string, unknown> }) => {
                relayCalls.push(request.body);
                if (relayDelayMs > 0) {
                    await new Promise((resolve) => setTimeout(resolve, relayDelayMs));
                }
                return { data: {}, status: relayStatus, headers: {} };
            },
            getJson: () => Promise.reject(new Error('unused')),
        } as unknown as AiRelayPort);
        facade = new ExperienceMapFacade(
            blockService,
            new ExperienceMapService(new ExperienceMapRepository(db.getRepository(ExperienceMap))),
            new ExperienceMetaService(metaRepository, blockRepository),
            new AiActivityCommitLogService(
                new AiActivityCommitLogRepository(db.getRepository(AiActivityCommitLog))
            ),
            new BlockCommitService(
                blockService,
                blockRepository,
                new BlockKindRepository(db.getRepository(BlockKindEntity))
            ),
            new AiCommitRequestRepository(db.getRepository(AiCommitRequest)),
            new AiExperienceSessionService(sessionRepository, {} as AiRelayPort),
            new AiRequestCancelService(cancelEventRepository, sessionRepository),
            cancelDelivery
        );
    });

    afterAll(async () => {
        await db?.destroy();
    });

    // 활동 A·B: 각각 기본 카테고리 5종과 기본 슬롯을 갖는다.
    let activityA: string;
    let activityB: string;

    beforeEach(async () => {
        await db.query('TRUNCATE users CASCADE');
        await db.query(`INSERT INTO users (id) VALUES (${userId})`);
        const map = await facade.getMap(userId);
        const group = map.roots.find((node) => node.kind === BlockKind.GROUP)!;
        activityA = group.children[0].id;
        await facade.updateBlockContent(userId, activityA, {
            content: '활동 A',
            expectedMapVersion: (await facade.getMap(userId)).mapVersion,
        });
        const created = await facade.createBlock(userId, {
            kind: BlockKind.EXPERIENCE,
            parentId: group.id,
            content: '활동 B',
            expectedMapVersion: (await facade.getMap(userId)).mapVersion,
        });
        activityB = created.id;
    });

    type Row = {
        id: string;
        parent_id: string | null;
        level: number;
        position: number;
        content: string | null;
    };
    const treeOf = async (activityId: string): Promise<Row[]> =>
        db.query(
            `WITH RECURSIVE t AS (
                SELECT id, parent_id, level, position, content FROM block WHERE id = $1
                UNION ALL
                SELECT b.id, b.parent_id, b.level, b.position, b.content FROM block b JOIN t ON b.parent_id = t.id
            )
            SELECT id::text, parent_id::text, level, position, content FROM t ORDER BY id`,
            [activityId]
        );
    const versionOf = async (activityId: string): Promise<number> => {
        const [row] = await db.query<{ v: string }[]>(
            'SELECT activity_version::text AS v FROM experience_meta WHERE block_id = $1',
            [activityId]
        );
        return Number(row.v);
    };
    const childOf = async (parentId: string, kind: BlockKind) => {
        const [row] = await db.query<{ id: string }[]>(
            'SELECT id::text FROM block WHERE parent_id = $1 AND kind = $2 ORDER BY position LIMIT 1',
            [parentId, kind]
        );
        return row.id;
    };
    // 하위 블록이 없는 첫 자식 (5단계 아래로 옮겨도 깊이 제한에 걸리지 않는다)
    const leafChildOf = async (parentId: string) => {
        const [row] = await db.query<{ id: string }[]>(
            `SELECT b.id::text FROM block b
              WHERE b.parent_id = $1 AND NOT EXISTS (SELECT 1 FROM block c WHERE c.parent_id = b.id)
              ORDER BY b.position LIMIT 1`,
            [parentId]
        );
        return row.id;
    };
    const mapVersion = async () => Number((await facade.getMap(userId)).mapVersion);
    const explicit = { message_id: '1', quote: '사용자 요청' };
    const commit = async (
        activityId: string,
        items: CommitItemReqDTO[],
        baseMapVersion?: number
    ) => {
        const requestId = randomUUID();
        return facade.commit({
            user_id: String(userId),
            request_id: requestId,
            activity_id: activityId,
            base_activity_version: await versionOf(activityId),
            base_map_version: baseMapVersion ?? (await mapVersion()),
            items,
        } as CommitReqDTO);
    };
    const linkRequestToActivity = async (activityId: string, requestId: string) => {
        const sessionId = randomUUID();
        await db.query(
            `INSERT INTO ai_experience_session (user_id, block_id, session_id) VALUES ($1, $2, $3)
             ON CONFLICT (user_id, block_id) DO NOTHING`,
            [userId, activityId, sessionId]
        );
        const [session] = await db.query<{ session_id: string }[]>(
            'SELECT session_id FROM ai_experience_session WHERE user_id = $1 AND block_id = $2',
            [userId, activityId]
        );
        await db.query(
            `INSERT INTO ai_experience_request (user_id, session_id, request_id, request_hash, status)
             VALUES ($1, $2, $3, repeat('0', 64), 'running')`,
            [userId, session.session_id, requestId]
        );
    };
    const completeRequest = (requestId: string) =>
        db.query("UPDATE ai_experience_request SET status = 'completed' WHERE request_id = $1", [
            requestId,
        ]);

    it('다른 활동이 바뀌어 맵 버전만 달라도 활동 버전이 같으면 저장한다', async () => {
        const staleMapVersion = await mapVersion();
        await commit(activityB, [
            {
                item_id: 'b1',
                action: CommitItemAction.ADD,
                parent_id: activityB,
                content: 'B 카테고리',
            },
        ]);

        const result = await commit(
            activityA,
            [
                {
                    item_id: 'a1',
                    action: CommitItemAction.ADD,
                    parent_id: activityA,
                    content: 'A 카테고리',
                },
            ],
            staleMapVersion
        );

        expect(result.applied[0].path).toBe('새로운 그룹 1 > 활동 A > A 카테고리');
        expect(result.previous_version).toBe(staleMapVersion + 1);
        expect(result.activity_version).toBe(result.previous_activity_version! + 1);
    });

    it('같은 활동이 바뀌었으면 ACTIVITY_VERSION_CONFLICT', async () => {
        const base = await versionOf(activityA);
        await commit(activityA, [
            {
                item_id: 'a1',
                action: CommitItemAction.ADD,
                parent_id: activityA,
                content: 'A 카테고리',
            },
        ]);

        await expect(
            facade.commit({
                user_id: String(userId),
                request_id: randomUUID(),
                activity_id: activityA,
                base_activity_version: base,
                base_map_version: await mapVersion(),
                items: [
                    {
                        item_id: 'x',
                        action: CommitItemAction.ADD,
                        parent_id: activityA,
                        content: 'X',
                    },
                ],
            } as CommitReqDTO)
        ).rejects.toMatchObject({
            response: {
                errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT,
                details: { currentActivityVersion: base + 1, recovery: 'refresh' },
            },
        });
    });

    it('생성·이동·이름 변경을 섞은 커밋을 되돌리면 단계·순서·이름이 원래대로 돌아오고, 다른 활동의 기록은 남는다', async () => {
        const before = await treeOf(activityA);
        const task = await childOf(activityA, BlockKind.SECTION_TASK);
        const learning = await childOf(activityA, BlockKind.SECTION_LEARNING);
        const taskSlot = await childOf(task, BlockKind.CONTENT);
        const requestId = randomUUID();
        await linkRequestToActivity(activityA, requestId);

        const result = await facade.commit({
            user_id: String(userId),
            request_id: requestId,
            activity_id: activityA,
            base_activity_version: await versionOf(activityA),
            base_map_version: await mapVersion(),
            items: [
                {
                    item_id: 'c1',
                    action: CommitItemAction.ADD,
                    parent_id: activityA,
                    content: '협업 경험',
                    placement: CommitPlacement.FIRST,
                },
                // 4단계 슬롯을 하위 블록과 함께 새 카테고리 아래로(단계 유지), 배운 점 슬롯은 업무 슬롯 아래로(5단계)
                {
                    item_id: 'm1',
                    action: CommitItemAction.MOVE,
                    target_id: taskSlot,
                    parent_item_id: 'c1',
                    explicit_request: explicit,
                },
                {
                    item_id: 'm2',
                    action: CommitItemAction.MOVE,
                    target_id: await leafChildOf(learning),
                    parent_id: await childOf(task, BlockKind.CONTENT),
                    placement: CommitPlacement.FIRST,
                    explicit_request: explicit,
                },
                {
                    item_id: 'r1',
                    action: CommitItemAction.UPDATE,
                    target_id: activityA,
                    content: '새 활동명',
                    explicit_request: explicit,
                },
            ],
        } as CommitReqDTO);
        expect(result.applied.map((item) => item.action)).toEqual([
            'add',
            'move',
            'move',
            'update',
        ]);

        // 다른 활동에 AI가 반영해도 A의 되돌리기는 남는다.
        await commit(activityB, [
            {
                item_id: 'b1',
                action: CommitItemAction.ADD,
                parent_id: activityB,
                content: 'B 카테고리',
            },
        ]);
        const map = await facade.getMap(userId);
        const metaOf = (id: string) => {
            const group = map.roots.find((node) => node.kind === BlockKind.GROUP)!;
            return group.children.find((node) => node.id === id)!.experienceMeta!;
        };
        expect(metaOf(activityA).revertibleRequestId).toBe(requestId);
        expect(metaOf(activityB).revertibleRequestId).not.toBeNull();

        await completeRequest(requestId);
        const reverted = await facade.revert(userId, requestId, activityA);

        expect(await treeOf(activityA)).toEqual(before);
        expect(reverted.activity_version).toBe(result.activity_version! + 1);
        const after = await facade.getMap(userId);
        const group = after.roots.find((node) => node.kind === BlockKind.GROUP)!;
        expect(
            group.children.find((n) => n.id === activityA)!.experienceMeta!.revertibleRequestId
        ).toBeNull();
        expect(
            group.children.find((n) => n.id === activityB)!.experienceMeta!.revertibleRequestId
        ).not.toBeNull();
    });

    it('카테고리 삭제를 되돌리면 하위 블록까지 같은 id로 복원한다', async () => {
        const created = await commit(activityA, [
            {
                item_id: 'c1',
                action: CommitItemAction.ADD,
                parent_id: activityA,
                content: '협업 경험',
            },
            {
                item_id: 'c2',
                action: CommitItemAction.ADD,
                parent_item_id: 'c1',
                content: '회의 정리',
            },
        ]);
        const before = await treeOf(activityA);
        const requestId = randomUUID();
        await linkRequestToActivity(activityA, requestId);

        await facade.commit({
            user_id: String(userId),
            request_id: requestId,
            activity_id: activityA,
            base_activity_version: await versionOf(activityA),
            base_map_version: await mapVersion(),
            items: [
                {
                    item_id: 'd1',
                    action: CommitItemAction.DELETE,
                    target_id: created.applied[0].block_id,
                    explicit_request: explicit,
                },
            ],
        } as CommitReqDTO);
        expect(await treeOf(activityA)).not.toEqual(before);

        await completeRequest(requestId);
        await facade.revert(userId, requestId, activityA);
        expect(await treeOf(activityA)).toEqual(before);
    });

    it('사용자가 그 활동을 직접 고치면 그 활동만 되돌릴 수 없다', async () => {
        const a = await commit(activityA, [
            {
                item_id: 'a1',
                action: CommitItemAction.ADD,
                parent_id: activityA,
                content: 'A 카테고리',
            },
        ]);
        await commit(activityB, [
            {
                item_id: 'b1',
                action: CommitItemAction.ADD,
                parent_id: activityB,
                content: 'B 카테고리',
            },
        ]);
        await facade.updateBlockContent(userId, a.applied[0].block_id, {
            content: '직접 수정',
            expectedMapVersion: String(await mapVersion()),
        });

        await expect(facade.revert(userId, a.request_id, activityA)).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_REVERT_EXPIRED },
        });
        const map = await facade.getMap(userId);
        const group = map.roots.find((node) => node.kind === BlockKind.GROUP)!;
        expect(
            group.children.find((n) => n.id === activityB)!.experienceMeta!.revertibleRequestId
        ).not.toBeNull();
    });

    it('예전 형식 요청은 맵 버전으로 검사하고 활동별 기록을 남긴다', async () => {
        const task = await childOf(activityA, BlockKind.SECTION_TASK);
        const requestId = randomUUID();

        const result = await facade.commit({
            user_id: String(userId),
            request_id: requestId,
            base_map_version: await mapVersion(),
            items: [
                {
                    item_id: 'it_1',
                    action: CommitItemAction.ADD,
                    parent_id: task,
                    content: '예전 형식',
                },
            ],
        } as CommitReqDTO);
        expect(result.activity_id).toBe(activityA);

        await expect(
            facade.commit({
                user_id: String(userId),
                request_id: randomUUID(),
                base_map_version: result.previous_version,
                items: [
                    {
                        item_id: 'it_1',
                        action: CommitItemAction.ADD,
                        parent_id: task,
                        content: '늦은 요청',
                    },
                ],
            } as CommitReqDTO)
        ).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT },
        });

        await facade.revert(userId, requestId);
        expect((await treeOf(activityA)).some((row) => row.content === '예전 형식')).toBe(false);
    });
    // 사용자 요청 근거가 필요한 작업을 담아, 요청을 활동 채팅에 연결한 뒤 새 형식으로 commit한다.
    const commitLinked = async (activityId: string, items: CommitItemReqDTO[]) => {
        const requestId = randomUUID();
        await linkRequestToActivity(activityId, requestId);
        const result = await facade.commit({
            user_id: String(userId),
            request_id: requestId,
            activity_id: activityId,
            base_activity_version: await versionOf(activityId),
            base_map_version: await mapVersion(),
            items,
        } as CommitReqDTO);
        await completeRequest(requestId);
        return result;
    };

    it('위로 옮긴 블록 아래에 새 블록을 만든 커밋도 되돌린다 (생성분은 단계를 내리지 않는다)', async () => {
        const task = await childOf(activityA, BlockKind.SECTION_TASK);
        const prepared = await commit(activityA, [
            {
                item_id: 'x',
                action: CommitItemAction.ADD,
                parent_id: await childOf(task, BlockKind.CONTENT),
                content: '5단계 내용',
            },
        ]);
        const fifthLevel = prepared.applied[0].block_id;
        const before = await treeOf(activityA);

        // 5단계 블록을 3단계로 올리고, 그 아래에 4단계 블록을 새로 만든다.
        const result = await commitLinked(activityA, [
            {
                item_id: 'm1',
                action: CommitItemAction.MOVE,
                target_id: fifthLevel,
                parent_id: activityA,
                explicit_request: explicit,
            },
            {
                item_id: 'a1',
                action: CommitItemAction.ADD,
                parent_id: fifthLevel,
                content: '새 하위 내용',
            },
        ]);

        await facade.revert(userId, result.request_id, activityA);
        expect(await treeOf(activityA)).toEqual(before);
    });

    it('추가만 한 커밋을 되돌려도 형제 순서가 원래 번호로 돌아온다', async () => {
        const before = await treeOf(activityA);
        const result = await commit(activityA, [
            {
                item_id: 'c1',
                action: CommitItemAction.ADD,
                parent_id: activityA,
                content: '맨 앞 카테고리',
                placement: CommitPlacement.FIRST,
            },
        ]);

        await facade.revert(userId, result.request_id, activityA);
        expect(await treeOf(activityA)).toEqual(before);
    });

    it('같은 요청에서 수정·삭제한 블록의 부모를 옮겨도 저장한다', async () => {
        // 4단계 부모와 5단계 자식. 부모를 3단계로 올리면 지운 자식이 옛 단계로 저장될 때 단계 트리거에 걸린다.
        const task = await childOf(activityA, BlockKind.SECTION_TASK);
        const prepared = await commit(activityA, [
            { item_id: 'p', action: CommitItemAction.ADD, parent_id: task, content: '부모' },
            { item_id: 'c', action: CommitItemAction.ADD, parent_item_id: 'p', content: '자식' },
        ]);
        const [parent, child] = prepared.applied.map((item) => item.block_id);

        await commitLinked(activityA, [
            { item_id: 'u1', action: CommitItemAction.UPDATE, target_id: child, content: '수정' },
            {
                item_id: 'd1',
                action: CommitItemAction.DELETE,
                target_id: child,
                explicit_request: explicit,
            },
            {
                item_id: 'm1',
                action: CommitItemAction.MOVE,
                target_id: parent,
                parent_id: activityA,
                explicit_request: explicit,
            },
        ]);

        const rows = await treeOf(activityA);
        expect(rows.find((row) => row.id === child)).toBeUndefined();
        expect(rows.find((row) => row.id === parent)).toMatchObject({
            parent_id: activityA,
            level: 3,
        });
    });
    // ---------- FO-235: 활동 삭제 시 AI 요청 중단 ----------

    type CancelRow = {
        event_id: string;
        request_id: string;
        session_id: string;
        block_id: string;
        delivery_status: string;
        attempts: number;
        delayed: boolean;
    };
    const cancelEvents = (): Promise<CancelRow[]> =>
        db.query(
            `SELECT event_id::text, request_id::text, session_id::text, block_id::text,
                    delivery_status, attempts, next_attempt_at > now() AS delayed
               FROM ai_request_cancel_event ORDER BY created_at`
        );
    const deleteActivity = async (activityId: string) =>
        facade.deleteBlock(userId, activityId, {
            expectedMapVersion: (await facade.getMap(userId)).mapVersion,
        });
    // 커밋 뒤 비동기로 보내는 즉시 전송이 끝날 때까지 기다린다.
    const waitFor = async (condition: () => Promise<boolean>) => {
        for (let i = 0; i < 50; i += 1) {
            if (await condition()) return;
            await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw new Error('timed out');
    };
    const ended = (code: string) => ({
        response: {
            errorCode: ErrorCode.EXPERIENCE_MAP_REQUEST_ENDED,
            details: { item_id: null, code, recovery: 'stop' },
        },
    });

    it('활동을 삭제하면 진행 중 요청마다 중단 통지를 기록하고 커밋 뒤 바로 보낸다', async () => {
        relayCalls.length = 0;
        relayStatus = 202;
        const running = randomUUID();
        const done = randomUUID();
        await linkRequestToActivity(activityA, running);
        await linkRequestToActivity(activityA, done);
        await db.query(
            `UPDATE ai_experience_request SET status = 'completed' WHERE request_id = $1`,
            [done]
        );
        const [session] = await db.query<{ session_id: string }[]>(
            'SELECT session_id::text FROM ai_experience_session WHERE block_id = $1',
            [activityA]
        );

        await deleteActivity(activityA);

        await waitFor(async () => (await cancelEvents())[0]?.delivery_status === 'DELIVERED');
        const [row, ...rest] = await cancelEvents();
        expect(rest).toHaveLength(0);
        expect(row).toMatchObject({
            request_id: running,
            session_id: session.session_id,
            block_id: activityA,
            attempts: 1,
        });
        expect(relayCalls).toEqual([
            {
                event_id: row.event_id,
                user_id: String(userId),
                activity_id: activityA,
                session_id: session.session_id,
                request_id: running,
                reason: 'activity_deleted',
            },
        ]);
    });

    it('실행 중인 활동 안의 블록 삭제는 막히고 중단 통지를 기록하지 않는다', async () => {
        await linkRequestToActivity(activityA, randomUUID());
        const task = await childOf(activityA, BlockKind.SECTION_TASK);

        await expect(
            facade.deleteBlock(userId, await childOf(task, BlockKind.CONTENT), {
                expectedMapVersion: (await facade.getMap(userId)).mapVersion,
            })
        ).rejects.toMatchObject({
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_AI_RUNNING },
        });

        expect(await cancelEvents()).toHaveLength(0);
    });

    it('전송에 실패하면 같은 event_id·같은 본문으로 늦춰서 다시 보낸다', async () => {
        relayCalls.length = 0;
        relayStatus = 404;
        await linkRequestToActivity(activityA, randomUUID());

        await deleteActivity(activityA);
        await waitFor(async () => (await cancelEvents())[0]?.attempts === 1);
        const [first] = await cancelEvents();
        expect(first).toMatchObject({ delivery_status: 'PENDING', attempts: 1, delayed: true });

        // 재전송 시각이 되면 다시 가져간다.
        relayStatus = 202;
        expect(await cancelDelivery.deliver()).toMatchObject({ DELIVERED: 0 });
        await db.query('UPDATE ai_request_cancel_event SET next_attempt_at = now()');
        expect(await cancelDelivery.deliver()).toMatchObject({ DELIVERED: 1 });

        const [second] = await cancelEvents();
        expect(second).toMatchObject({
            event_id: first.event_id,
            delivery_status: 'DELIVERED',
            attempts: 2,
        });
        expect(relayCalls).toHaveLength(2);
        expect(relayCalls[1]).toEqual(relayCalls[0]);
    });

    it('활동 삭제 뒤 도착한 commit은 새 형식·예전 형식 모두 ACTIVITY_DELETED로 거절한다', async () => {
        const requestId = randomUUID();
        await linkRequestToActivity(activityA, requestId);
        const baseActivityVersion = await versionOf(activityA);
        const items = [
            {
                item_id: 'a1',
                action: CommitItemAction.ADD,
                parent_id: activityA,
                content: '늦은 결과',
            },
        ];

        await deleteActivity(activityA);

        await expect(
            facade.commit({
                user_id: String(userId),
                request_id: requestId,
                activity_id: activityA,
                base_activity_version: baseActivityVersion,
                base_map_version: await mapVersion(),
                items,
            } as CommitReqDTO)
        ).rejects.toMatchObject(ended('ACTIVITY_DELETED'));
        await expect(
            facade.commit({
                user_id: String(userId),
                request_id: requestId,
                base_map_version: await mapVersion(),
                items,
            } as CommitReqDTO)
        ).rejects.toMatchObject(ended('ACTIVITY_DELETED'));
    });

    it('사용자가 중지한 요청의 commit은 REQUEST_CANCELLED로 거절한다', async () => {
        const requestId = randomUUID();
        await linkRequestToActivity(activityA, requestId);
        await db.query(
            `UPDATE ai_experience_request SET status = 'failed', error = '{"code":"cancelled"}'
              WHERE request_id = $1`,
            [requestId]
        );

        await expect(
            facade.commit({
                user_id: String(userId),
                request_id: requestId,
                activity_id: activityA,
                base_activity_version: await versionOf(activityA),
                base_map_version: await mapVersion(),
                items: [
                    {
                        item_id: 'a1',
                        action: CommitItemAction.ADD,
                        parent_id: activityA,
                        content: '취소 뒤 결과',
                    },
                ],
            } as CommitReqDTO)
        ).rejects.toMatchObject(ended('REQUEST_CANCELLED'));
    });

    it('삭제와 commit이 동시에 와도 commit은 먼저 끝나거나 ACTIVITY_DELETED로 거절된다', async () => {
        relayStatus = 202;
        for (let round = 0; round < 5; round += 1) {
            const created = await facade.createBlock(userId, {
                kind: BlockKind.EXPERIENCE,
                parentId: (await facade.getMap(userId)).roots.find(
                    (node) => node.kind === BlockKind.GROUP
                )!.id,
                content: `동시성 ${round}`,
                expectedMapVersion: (await facade.getMap(userId)).mapVersion,
            });
            const activityId = created.id;
            const requestId = randomUUID();
            await linkRequestToActivity(activityId, requestId);
            const base = {
                user_id: String(userId),
                request_id: requestId,
                activity_id: activityId,
                base_activity_version: await versionOf(activityId),
                base_map_version: await mapVersion(),
                items: [
                    {
                        item_id: 'a1',
                        action: CommitItemAction.ADD,
                        parent_id: activityId,
                        content: '동시 결과',
                    },
                ],
            } as CommitReqDTO;
            const mapVersionNow = (await facade.getMap(userId)).mapVersion;

            const [committed, deleted] = await Promise.allSettled([
                facade.commit(base),
                // 맵 버전은 commit이 먼저 끝나면 바뀌므로, 삭제는 맵 버전 충돌이면 다시 시도한다.
                facade
                    .deleteBlock(userId, activityId, { expectedMapVersion: mapVersionNow })
                    .catch(async () => deleteActivity(activityId)),
            ]);

            expect(deleted.status).toBe('fulfilled');
            if (committed.status === 'rejected') {
                expect(committed.reason).toMatchObject(ended('ACTIVITY_DELETED'));
            }
            const [{ count }] = await db.query<{ count: string }[]>(
                'SELECT count(*)::text AS count FROM block WHERE id = $1',
                [activityId]
            );
            expect(count).toBe('0');
        }
    });

    it('가져간 통지는 선점 시간 동안 다른 작업이 다시 가져가지 못한다', async () => {
        relayStatus = 503;
        await linkRequestToActivity(activityA, randomUUID());
        await deleteActivity(activityA);
        await waitFor(async () => (await cancelEvents())[0]?.attempts === 1);
        await db.query('UPDATE ai_request_cancel_event SET next_attempt_at = now()');

        const repository = new AiRequestCancelEventRepository(
            db.getRepository(AiRequestCancelEvent)
        );
        const first = await repository.claimDue(1, 60_000);
        const second = await repository.claimDue(1, 60_000);

        expect(first).toHaveLength(1);
        expect(second).toHaveLength(0);
    });

    it('24시간이 지난 통지는 보내지 않고 GAVE_UP으로 둔다', async () => {
        relayStatus = 503;
        await linkRequestToActivity(activityA, randomUUID());
        await deleteActivity(activityA);
        await waitFor(async () => (await cancelEvents())[0]?.attempts === 1);
        await db.query(
            `UPDATE ai_request_cancel_event
                SET created_at = now() - interval '25 hours', next_attempt_at = now()`
        );
        relayCalls.length = 0;

        expect(await cancelDelivery.deliver()).toMatchObject({ GAVE_UP: 1 });

        expect(relayCalls).toHaveLength(0);
        expect((await cancelEvents())[0]).toMatchObject({ delivery_status: 'GAVE_UP' });
    });

    it('재전송 시각은 처음 기록하고 24시간이 되는 시각을 넘기지 않는다', async () => {
        relayStatus = 503;
        await linkRequestToActivity(activityA, randomUUID());
        await deleteActivity(activityA);
        await waitFor(async () => (await cancelEvents())[0]?.attempts === 1);
        // 24시간까지 10초 남았고, 시도가 쌓여 원래 간격은 1시간이다. AI 응답은 3초 걸린다.
        // 전송 전 남은 시간(10초)을 전송 뒤 시각에 더하면 24시간을 3초 넘긴다. DB 시각 기준으로 잘라야 한다.
        await db.query(
            `UPDATE ai_request_cancel_event
                SET created_at = now() - interval '24 hours' + interval '10 seconds',
                    attempts = 20, next_attempt_at = now()`
        );

        relayDelayMs = 3_000;
        try {
            expect(await cancelDelivery.deliver()).toMatchObject({ RETRY: 1 });
        } finally {
            relayDelayMs = 0;
        }

        const [row] = await db.query<{ capped: boolean; pending: string }[]>(
            `SELECT next_attempt_at <= created_at + interval '24 hours' AS capped,
                    delivery_status AS pending
               FROM ai_request_cancel_event`
        );
        expect(row).toEqual({ capped: true, pending: 'PENDING' });
    });

    it('보관 기간(7일)이 지난 중단 통지는 지운다', async () => {
        await linkRequestToActivity(activityA, randomUUID());
        await deleteActivity(activityA);
        await db.query(`UPDATE ai_request_cancel_event SET created_at = now() - interval '8 days'`);

        await cancelDelivery.runCleanup();

        expect(await cancelEvents()).toHaveLength(0);
    });

    describe('에이전트가 실행 중인 활동의 직접 편집 차단 (FO-230)', () => {
        const aiRunning = {
            response: { errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_AI_RUNNING },
        };
        const renameActivity = async (activityId: string, content: string) =>
            facade.updateBlockContent(userId, activityId, {
                content,
                expectedMapVersion: String(await mapVersion()),
            });
        const setRequestState = (requestId: string, setClause: string) =>
            db.query(`UPDATE ai_experience_request SET ${setClause} WHERE request_id = $1`, [
                requestId,
            ]);

        it('실행 중인 활동의 편집은 막고 다른 활동의 편집은 저장한다', async () => {
            await linkRequestToActivity(activityA, randomUUID());
            const mapVersionBefore = await mapVersion();

            await expect(renameActivity(activityA, '막힌 수정')).rejects.toMatchObject(aiRunning);
            expect(await mapVersion()).toBe(mapVersionBefore);

            await renameActivity(activityB, '활동 B 수정');
            expect(await mapVersion()).toBe(mapVersionBefore + 1);
        });

        it.each([
            ['완료', "status = 'completed'"],
            ['실패', "status = 'failed'"],
            ['취소', `status = 'failed', error = '{"code":"cancelled"}'::jsonb`],
            ['lease 만료', "lease_expires_at = now() - interval '1 minute'"],
        ])('요청이 %s되면 다시 편집할 수 있다', async (_label, setClause) => {
            const requestId = randomUUID();
            await linkRequestToActivity(activityA, requestId);
            await setRequestState(requestId, setClause);
            const versionBefore = await versionOf(activityA);

            await renameActivity(activityA, '다시 편집');

            expect(await versionOf(activityA)).toBe(versionBefore + 1);
        });

        it('lease가 남아 있으면 실행 중으로 본다', async () => {
            const requestId = randomUUID();
            await linkRequestToActivity(activityA, requestId);
            await setRequestState(requestId, "lease_expires_at = now() + interval '5 minutes'");

            await expect(renameActivity(activityA, '막힌 수정')).rejects.toMatchObject(aiRunning);
        });

        it('두 활동에 걸친 이동은 도착 활동이 실행 중이어도 막는다', async () => {
            await linkRequestToActivity(activityB, randomUUID());
            const taskSlot = await childOf(
                await childOf(activityA, BlockKind.SECTION_TASK),
                BlockKind.CONTENT
            );

            await expect(
                facade.moveBlock(userId, taskSlot, {
                    parentId: await childOf(activityB, BlockKind.SECTION_TASK),
                    position: 0,
                    expectedMapVersion: String(await mapVersion()),
                })
            ).rejects.toMatchObject(aiRunning);
        });

        it('되돌리기는 실행 중이면 막고 끝나면 진행한다', async () => {
            const committed = await commit(activityA, [
                {
                    item_id: 'a1',
                    action: CommitItemAction.ADD,
                    parent_id: activityA,
                    content: 'A 카테고리',
                },
            ]);
            const runningRequestId = randomUUID();
            await linkRequestToActivity(activityA, runningRequestId);

            await expect(
                facade.revert(userId, committed.request_id, activityA)
            ).rejects.toMatchObject(aiRunning);

            await setRequestState(runningRequestId, "status = 'completed'");
            await facade.revert(userId, committed.request_id, activityA);
        });

        it('활동 자체 삭제는 실행 중이어도 진행한다', async () => {
            await linkRequestToActivity(activityA, randomUUID());

            await facade.deleteBlock(userId, activityA, {
                expectedMapVersion: String(await mapVersion()),
            });

            const [row] = await db.query<{ count: string }[]>(
                'SELECT count(*)::text AS count FROM block WHERE id = $1',
                [activityA]
            );
            expect(row.count).toBe('0');
        });
    });

    describe('수동 편집의 활동 버전 검사 (FO-236)', () => {
        const nameOf = async (blockId: string) => {
            const [row] = await db.query<{ content: string | null }[]>(
                'SELECT content FROM block WHERE id = $1',
                [blockId]
            );
            return row.content;
        };

        it('다른 활동이 바뀌어 맵 버전이 낡아도 이 활동 버전이 같으면 저장한다', async () => {
            const staleMapVersion = String(await mapVersion());
            const activityVersionA = await versionOf(activityA);
            await facade.updateBlockContent(userId, activityB, {
                content: '활동 B 수정',
                expectedMapVersion: staleMapVersion,
            });

            await facade.updateBlockContent(userId, activityA, {
                content: '활동 A 수정',
                expectedMapVersion: staleMapVersion,
                expectedActivityId: activityA,
                expectedActivityVersion: String(activityVersionA),
            });

            expect(await nameOf(activityA)).toBe('활동 A 수정');
            expect(await versionOf(activityA)).toBe(activityVersionA + 1);
            expect(await mapVersion()).toBe(Number(staleMapVersion) + 2);
        });

        it('이 활동이 바뀌었으면 ACTIVITY_VERSION_CONFLICT로 거절하고 바꾸지 않는다', async () => {
            const staleActivityVersion = String(await versionOf(activityA));
            const section = await childOf(activityA, BlockKind.SECTION_TASK);
            await facade.updateBlockContent(userId, activityA, {
                content: '먼저 바뀐 이름',
                expectedMapVersion: String(await mapVersion()),
            });
            const sectionNameBefore = await nameOf(section);
            const mapVersionBefore = await mapVersion();

            await expect(
                facade.updateBlockContent(userId, section, {
                    content: '늦은 수정',
                    expectedMapVersion: String(mapVersionBefore),
                    expectedActivityId: activityA,
                    expectedActivityVersion: staleActivityVersion,
                })
            ).rejects.toMatchObject({
                response: { errorCode: ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT },
            });
            expect(await nameOf(section)).toBe(sectionNameBefore);
            expect(await mapVersion()).toBe(mapVersionBefore);
        });

        it('대상이 다른 활동으로 옮겨졌으면 활동 버전 값이 같아도 맵 버전으로 거절한다', async () => {
            const taskSlot = await childOf(
                await childOf(activityA, BlockKind.SECTION_TASK),
                BlockKind.CONTENT
            );
            const staleMapVersion = String(await mapVersion());
            const readVersionA = await versionOf(activityA);
            await facade.moveBlock(userId, taskSlot, {
                parentId: await childOf(activityB, BlockKind.SECTION_TASK),
                position: 0,
                expectedMapVersion: staleMapVersion,
            });
            await facade.updateBlockContent(userId, taskSlot, {
                content: '이동 뒤 수정',
                expectedMapVersion: String(await mapVersion()),
            });
            await db.query('UPDATE experience_meta SET activity_version = $1 WHERE block_id = $2', [
                readVersionA,
                activityB,
            ]);

            await expect(
                facade.updateBlockContent(userId, taskSlot, {
                    content: '늦은 수정',
                    expectedMapVersion: staleMapVersion,
                    expectedActivityId: activityA,
                    expectedActivityVersion: String(readVersionA),
                })
            ).rejects.toMatchObject({
                response: { errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT },
            });
            expect(await nameOf(taskSlot)).toBe('이동 뒤 수정');
        });

        it('두 활동에 걸친 이동은 활동 버전을 보내도 맵 버전으로 검사한다', async () => {
            const taskSlot = await childOf(
                await childOf(activityA, BlockKind.SECTION_TASK),
                BlockKind.CONTENT
            );
            const targetSection = await childOf(activityB, BlockKind.SECTION_TASK);
            const staleMapVersion = String(await mapVersion());
            await facade.updateBlockContent(userId, activityB, {
                content: '활동 B 수정',
                expectedMapVersion: staleMapVersion,
            });
            const versionA = await versionOf(activityA);
            const versionB = await versionOf(activityB);
            const move = (expectedMapVersion: string) =>
                facade.moveBlock(userId, taskSlot, {
                    parentId: targetSection,
                    position: 0,
                    expectedMapVersion,
                    expectedActivityId: activityA,
                    expectedActivityVersion: String(versionA),
                });

            await expect(move(staleMapVersion)).rejects.toMatchObject({
                response: { errorCode: ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT },
            });
            await move(String(await mapVersion()));

            expect(await versionOf(activityA)).toBe(versionA + 1);
            expect(await versionOf(activityB)).toBe(versionB + 1);
        });

        it('활동 자체 삭제는 그 활동 버전으로 검사한다', async () => {
            const staleMapVersion = String(await mapVersion());
            const versionB = String(await versionOf(activityB));
            await facade.updateBlockContent(userId, activityA, {
                content: '활동 A 수정',
                expectedMapVersion: staleMapVersion,
            });

            await facade.deleteBlock(userId, activityB, {
                expectedMapVersion: staleMapVersion,
                expectedActivityId: activityB,
                expectedActivityVersion: versionB,
            });

            const [row] = await db.query<{ count: string }[]>(
                'SELECT count(*)::text AS count FROM block WHERE id = $1',
                [activityB]
            );
            expect(row.count).toBe('0');
        });
    });
});

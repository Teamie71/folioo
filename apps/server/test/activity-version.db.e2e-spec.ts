import { DataSource, Repository } from 'typeorm';
import { BlockRepository } from '../src/modules/block/infrastructure/repositories/block.repository';
import { ExperienceMetaRepository } from '../src/modules/block/infrastructure/repositories/experience-meta.repository';
import { BlockKindRepository } from '../src/modules/block/infrastructure/repositories/block-kind.repository';
import { BlockService } from '../src/modules/block/application/services/block.service';
import { Block } from '../src/modules/block/domain/block.entity';
import { ExperienceMeta } from '../src/modules/block/domain/experience-meta.entity';

const databaseUrl = process.env.BLOCK_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

/**
 * 활동 버전 갱신 대상을 찾는 재귀 쿼리와 버전 증가 쿼리를 실제 PostgreSQL에서 확인한다 (FO-219).
 * 격리된 로컬 block_test DB에서만 돈다.
 */
describeDatabase('Activity version PostgreSQL queries', () => {
    let db: DataSource;
    let blocks: BlockRepository;
    let metas: ExperienceMetaRepository;

    beforeAll(async () => {
        const url = new URL(databaseUrl!);
        if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/block_test') {
            throw new Error('Only an isolated local block_test database is allowed');
        }
        db = new DataSource({ type: 'postgres', url: databaseUrl });
        await db.initialize();
        await db.query('DROP SCHEMA public CASCADE');
        await db.query('CREATE SCHEMA public');
        await db.query(`CREATE TYPE block_kind_enum AS ENUM
            ('GROUP_UNCATEGORIZED', 'GROUP', 'EXPERIENCE', 'SECTION_TASK', 'CONTENT')`);
        await db.query(`CREATE TABLE block (
            id BIGINT PRIMARY KEY, user_id INT NOT NULL, parent_id BIGINT NULL REFERENCES block(id) ON DELETE CASCADE,
            level SMALLINT NOT NULL, kind block_kind_enum NOT NULL, UNIQUE (id, kind)
        )`);
        await db.query(`CREATE TABLE experience_meta (
            block_id BIGINT PRIMARY KEY,
            block_kind block_kind_enum NOT NULL DEFAULT 'EXPERIENCE' CHECK (block_kind = 'EXPERIENCE'),
            activity_version BIGINT NOT NULL DEFAULT 1 CHECK (activity_version >= 1),
            FOREIGN KEY (block_id, block_kind) REFERENCES block(id, kind) ON DELETE CASCADE
        )`);
        const query = (sql: string, params?: unknown[]) => db.query(sql, params);
        blocks = new BlockRepository({ query } as unknown as Repository<Block>);
        metas = new ExperienceMetaRepository({ query } as unknown as Repository<ExperienceMeta>);
    });

    beforeEach(async () => {
        await db.query('TRUNCATE block CASCADE');
        // 사용자 1: 그룹(10) > 활동 A(20) > 섹션(30) > 내용(40) > 내용(50), 그룹(10) > 활동 B(21) > 내용(31)
        // 사용자 2: 그룹(11) > 활동 C(22)
        await db.query(`INSERT INTO block (id, user_id, parent_id, level, kind) VALUES
            (10, 1, NULL, 1, 'GROUP'), (20, 1, 10, 2, 'EXPERIENCE'), (30, 1, 20, 3, 'SECTION_TASK'),
            (40, 1, 30, 4, 'CONTENT'), (50, 1, 40, 5, 'CONTENT'),
            (21, 1, 10, 2, 'EXPERIENCE'), (31, 1, 21, 3, 'CONTENT'),
            (11, 2, NULL, 1, 'GROUP'), (22, 2, 11, 2, 'EXPERIENCE')`);
        await db.query(`INSERT INTO experience_meta (block_id) VALUES (20), (21), (22)`);
    });

    afterAll(async () => {
        await db?.destroy();
    });

    const versionOf = async (id: number): Promise<string> => {
        const rows = await db.query<{ v: string }[]>(
            'SELECT activity_version::text AS v FROM experience_meta WHERE block_id = $1',
            [id]
        );
        return rows[0]?.v;
    };

    it('3~5단계 블록은 자신이 속한 활동을 찾는다', async () => {
        await expect(blocks.findActivityIdsByBlockIds(1, ['50'])).resolves.toEqual(['20']);
        await expect(blocks.findActivityIdsByBlockIds(1, ['30'])).resolves.toEqual(['20']);
    });

    it('여러 활동의 블록을 주면 활동별로 한 번씩 돌려준다', async () => {
        const ids = await blocks.findActivityIdsByBlockIds(1, ['40', '50', '31']);
        expect(ids.sort()).toEqual(['20', '21']);
    });

    it('활동 블록은 자기 자신, 그룹 블록은 결과에 없다', async () => {
        await expect(blocks.findActivityIdsByBlockIds(1, ['21'])).resolves.toEqual(['21']);
        await expect(blocks.findActivityIdsByBlockIds(1, ['10'])).resolves.toEqual([]);
    });

    it('앞자리 0·공백·부호가 붙은 id도 서비스에서 정규화하면 같은 활동을 찾는다', async () => {
        const service = new BlockService(
            blocks,
            {} as BlockKindRepository,
            {} as ExperienceMetaRepository
        );
        await expect(
            service.resolveActivityIds(1, ['00000000000000000040', ' 31 ', '+30'])
        ).resolves.toEqual(expect.arrayContaining(['20', '21']));
        const rows = await db.query<{ id: string }[]>(
            `SELECT id::text AS id FROM block WHERE id = '00000000000000000040'::bigint`
        );
        expect(rows).toEqual([{ id: '40' }]);
    });

    it('다른 사용자의 블록은 찾지 않는다', async () => {
        await expect(blocks.findActivityIdsByBlockIds(1, ['22'])).resolves.toEqual([]);
    });

    it('활동 버전을 1씩 올리고 다른 활동은 그대로 둔다', async () => {
        await metas.incrementActivityVersions(['20']);
        await metas.incrementActivityVersions(['20', '21']);

        expect(await versionOf(20)).toBe('3');
        expect(await versionOf(21)).toBe('2');
        expect(await versionOf(22)).toBe('1');
    });

    // 맵 조회(readMap)는 트리와 meta를 따로 읽는다. 조회 사이에 다른 쓰기가 커밋될 때 격리 수준별로 무엇이 보이는지 확인한다.
    const readTreeThenMeta = async (isolation: 'READ COMMITTED' | 'REPEATABLE READ') => {
        const runner = db.createQueryRunner();
        await runner.connect();
        await runner.startTransaction(isolation);
        try {
            const tree = (await runner.query(
                'SELECT id::text AS id FROM block WHERE user_id = 1'
            )) as { id: string }[];
            // 다른 요청: 활동 20 아래에 블록을 추가하고 버전을 올린 뒤 커밋
            await db.query(
                `INSERT INTO block (id, user_id, parent_id, level, kind) VALUES (60, 1, 30, 4, 'CONTENT')`
            );
            await metas.incrementActivityVersions(['20']);
            const meta = (await runner.query(
                'SELECT activity_version::text AS v FROM experience_meta WHERE block_id = 20'
            )) as { v: string }[];
            await runner.commitTransaction();
            return { treeHasNewBlock: tree.some((row) => row.id === '60'), version: meta[0].v };
        } finally {
            await runner.release();
        }
    };

    it('READ COMMITTED에서는 이전 트리와 새 활동 버전이 섞인다', async () => {
        await expect(readTreeThenMeta('READ COMMITTED')).resolves.toEqual({
            treeHasNewBlock: false,
            version: '2',
        });
    });

    it('REPEATABLE READ에서는 트리와 활동 버전이 같은 시점이다', async () => {
        await expect(readTreeThenMeta('REPEATABLE READ')).resolves.toEqual({
            treeHasNewBlock: false,
            version: '1',
        });
    });

    it('이미 삭제된 활동은 무시한다', async () => {
        await db.query('DELETE FROM block WHERE id = 21');
        await expect(metas.incrementActivityVersions(['21', '20'])).resolves.toBeUndefined();
        expect(await versionOf(20)).toBe('2');
    });
});

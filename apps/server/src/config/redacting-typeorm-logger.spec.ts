import { RedactingTypeOrmLogger, redact } from './redacting-typeorm-logger';

// 콘솔 로거는 ANSI 색상 코드를 붙이므로 지우고 비교한다.
const ANSI_COLOR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

describe('RedactingTypeOrmLogger', () => {
    let output: string[];
    let spies: jest.SpyInstance[];

    beforeEach(() => {
        output = [];
        const capture = (...args: unknown[]) => {
            output.push(args.map(String).join(' ').replace(ANSI_COLOR, ''));
        };
        spies = [
            jest.spyOn(console, 'log').mockImplementation(capture),
            jest.spyOn(console, 'info').mockImplementation(capture),
            jest.spyOn(console, 'error').mockImplementation(capture),
            jest.spyOn(console, 'warn').mockImplementation(capture),
        ];
    });

    afterEach(() => spies.forEach((spy) => spy.mockRestore()));

    it('attachment 쿼리는 파라미터를 가린다', () => {
        const logger = new RedactingTypeOrmLogger(['query', 'error']);
        const query = 'INSERT INTO "attachment"("id", "filename") VALUES ($1, $2)';

        logger.logQuery(query, ['8f1c', '홍길동_이력서.pdf']);
        logger.logQueryError('check violation', query, ['8f1c', '홍길동_이력서.pdf']);

        const logged = output.join('\n');
        expect(logged).toContain('INSERT INTO "attachment"');
        expect(logged).not.toContain('홍길동_이력서.pdf');
        expect(logged).toContain('[REDACTED]');
    });

    it('다른 테이블 쿼리는 파라미터를 그대로 기록한다', () => {
        const logger = new RedactingTypeOrmLogger(['query']);
        logger.logQuery('SELECT * FROM "block" WHERE "id" = $1', ['42']);
        expect(output.join('\n')).toContain('42');
    });

    it('비슷한 이름의 다른 단어는 가리지 않는다', () => {
        expect(redact('SELECT * FROM "attachments_legacy" WHERE id = $1', ['1'])).toEqual(['1']);
        expect(redact('SELECT is_active FROM users WHERE id = $1', ['1'])).toEqual(['1']);
    });

    it('파라미터가 없으면 그대로 둔다', () => {
        expect(redact('SELECT * FROM attachment', undefined)).toBeUndefined();
        expect(redact('SELECT * FROM attachment', [])).toEqual([]);
    });
});

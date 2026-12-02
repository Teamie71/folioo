import { AdvancedConsoleLogger, LoggerOptions, QueryRunner } from 'typeorm';

/**
 * 파라미터에 개인정보가 들어갈 수 있는 테이블. 이 테이블을 다루는 쿼리는 파라미터를 빼고 기록한다.
 *
 * - attachment: 파일명은 개인정보일 수 있다(FO-187).
 */
const SENSITIVE_TABLE_PATTERN = /\battachment\b/i;

export const REDACTED_PARAMETERS = ['[REDACTED]'];

/**
 * dev·local의 쿼리 로깅은 INSERT·UPDATE 파라미터를 그대로 출력한다.
 * 민감한 테이블의 쿼리만 파라미터를 가리고, 다른 쿼리의 디버깅 로그는 그대로 둔다.
 */
export class RedactingTypeOrmLogger extends AdvancedConsoleLogger {
    constructor(options?: LoggerOptions) {
        super(options);
    }

    logQuery(query: string, parameters?: unknown[], queryRunner?: QueryRunner): void {
        super.logQuery(query, redact(query, parameters), queryRunner);
    }

    logQueryError(
        error: string,
        query: string,
        parameters?: unknown[],
        queryRunner?: QueryRunner
    ): void {
        super.logQueryError(error, query, redact(query, parameters), queryRunner);
    }

    logQuerySlow(
        time: number,
        query: string,
        parameters?: unknown[],
        queryRunner?: QueryRunner
    ): void {
        super.logQuerySlow(time, query, redact(query, parameters), queryRunner);
    }
}

export function redact(query: string, parameters?: unknown[]): unknown[] | undefined {
    if (!parameters?.length || !SENSITIVE_TABLE_PATTERN.test(query)) {
        return parameters;
    }
    return REDACTED_PARAMETERS;
}

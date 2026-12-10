const BIGINT_MAX = 9223372036854775807n;

/**
 * 저장된 bigint 행 id(1 ~ 2^63-1)의 표준 문자열인지 확인한다.
 * 앞자리 0·부호·공백은 허용하지 않는다. 서버가 내려준 id만 받도록 해 DB 캐스트 오류(500)를 막는다.
 */
export function isBigintIdString(value: unknown): value is string {
    return (
        typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= BIGINT_MAX
    );
}

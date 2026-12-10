import { BusinessException } from '../exceptions/business.exception';
import { ErrorCode } from '../exceptions/error-code.enum';
import { ParseBigintIdPipe } from './parse-bigint-id.pipe';

describe('ParseBigintIdPipe', () => {
    const pipe = new ParseBigintIdPipe();

    it.each(['1', '12', '9223372036854775807'])('%s는 통과한다', (value) => {
        expect(pipe.transform(value)).toBe(value);
    });

    it.each(['abc', '0', '-1', '1.5', '012', '+12', ' 12', '', '9223372036854775808'])(
        "'%s'는 400으로 거절한다",
        (value) => {
            expect(() => pipe.transform(value)).toThrow(
                new BusinessException(ErrorCode.BAD_REQUEST)
            );
        }
    );
});

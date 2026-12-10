import { Injectable, PipeTransform } from '@nestjs/common';
import { BusinessException } from '../exceptions/business.exception';
import { ErrorCode } from '../exceptions/error-code.enum';
import { isBigintIdString } from '../utils/bigint-id.util';

/** 경로의 bigint id가 표준 문자열(1 ~ 2^63-1)이 아니면 400으로 거절한다. */
@Injectable()
export class ParseBigintIdPipe implements PipeTransform<string, string> {
    transform(value: string): string {
        if (!isBigintIdString(value)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST);
        }
        return value;
    }
}

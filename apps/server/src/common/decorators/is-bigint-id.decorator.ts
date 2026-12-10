import { ValidateBy, ValidationOptions, buildMessage } from 'class-validator';
import { isBigintIdString } from '../utils/bigint-id.util';

/** DTO 필드가 bigint 행 id의 표준 문자열(1 ~ 2^63-1)인지 검증한다. */
export function IsBigintId(validationOptions?: ValidationOptions): PropertyDecorator {
    return ValidateBy(
        {
            name: 'isBigintId',
            validator: {
                validate: (value: unknown) => isBigintIdString(value),
                defaultMessage: buildMessage(
                    (eachPrefix) => `${eachPrefix}$property must be a bigint id string`,
                    validationOptions
                ),
            },
        },
        validationOptions
    );
}

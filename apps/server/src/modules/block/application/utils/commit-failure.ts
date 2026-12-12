import { HttpException } from '@nestjs/common';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { ErrorMap } from 'src/common/exceptions/error-code';

// AI가 실패 응답을 받고 할 일 (스펙 3번)
// repair: 내용을 보정해 다시 저장, refresh: 최신 상태를 다시 읽고 재검증,
// ask_user: 사용자에게 확인, stop: 이번 변경안 저장 중단
export type CommitRecovery = 'repair' | 'refresh' | 'ask_user' | 'stop';

// commit 실패 응답의 error.details. 기존 오류 형식(errorCode·reason)은 그대로 두고 이 정보를 더한다.
export interface CommitFailureDetails {
    // 실패한 작업. 요청 전체의 문제(버전 충돌 등)는 null
    item_id: string | null;
    code: string;
    reason: string;
    required_condition: string;
    recovery: CommitRecovery;
    [extra: string]: unknown;
}

interface CommitFailureSpec {
    code: string;
    reason?: string;
    requiredCondition: string;
    recovery: CommitRecovery;
    extra?: Record<string, unknown>;
}

export function commitFailure(errorCode: ErrorCode, spec: CommitFailureSpec): BusinessException {
    const details: CommitFailureDetails = {
        ...spec.extra,
        item_id: null,
        code: spec.code,
        reason: spec.reason ?? ErrorMap[errorCode].message,
        required_condition: spec.requiredCondition,
        recovery: spec.recovery,
    };
    return new BusinessException(errorCode, details);
}

// 작업 검증 중 난 오류에 실패한 item_id를 붙인다. 세부 정보가 없는 기존 오류는 오류 코드별 기본값을 채운다.
export function withFailedItem(error: unknown, itemId: string): unknown {
    if (!(error instanceof HttpException)) {
        return error;
    }
    const response = error.getResponse() as { errorCode?: string; details?: unknown };
    const errorCode = response.errorCode as ErrorCode | undefined;
    if (!errorCode || !(errorCode in ErrorMap)) {
        return error;
    }
    const details = isCommitFailureDetails(response.details)
        ? response.details
        : defaultFailureDetails(errorCode, response.details);
    if (!details) {
        return error;
    }
    return new BusinessException(errorCode, { ...details, item_id: itemId });
}

function isCommitFailureDetails(details: unknown): details is CommitFailureDetails {
    return typeof details === 'object' && details !== null && 'recovery' in details;
}

const DEFAULT_FAILURES: Partial<Record<ErrorCode, Omit<CommitFailureSpec, 'extra'>>> = {
    [ErrorCode.BLOCK_CONTENT_TOO_LONG]: {
        code: 'CONTENT_TOO_LONG',
        requiredCondition: '내용은 비어 있지 않고 500자 이내여야 합니다.',
        recovery: 'repair',
    },
    [ErrorCode.BLOCK_SECTION_ALREADY_EXISTS]: {
        code: 'SECTION_ALREADY_EXISTS',
        requiredCondition: '활동마다 같은 기본 카테고리는 하나만 있을 수 있습니다.',
        recovery: 'refresh',
    },
    [ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY]: {
        code: 'INVALID_HIERARCHY',
        requiredCondition: '작업 종류별로 허용된 단계와 부모에만 적용할 수 있습니다.',
        recovery: 'repair',
    },
    [ErrorCode.EXPERIENCE_MAP_INVALID_TARGET]: {
        code: 'INVALID_TARGET',
        requiredCondition: '대상 블록이 현재 맵에 있고 이 작업을 적용할 수 있어야 합니다.',
        recovery: 'refresh',
    },
    [ErrorCode.EXPERIENCE_MAP_UNKNOWN_SLOT_ID]: {
        code: 'UNKNOWN_SLOT_ID',
        requiredCondition: '템플릿 카탈로그에 있는 slot_id여야 합니다.',
        recovery: 'repair',
    },
};

function defaultFailureDetails(
    errorCode: ErrorCode,
    previousDetails: unknown
): CommitFailureDetails | null {
    const spec = DEFAULT_FAILURES[errorCode];
    if (!spec) {
        return null;
    }
    const extra =
        typeof previousDetails === 'object' && previousDetails !== null
            ? (previousDetails as Record<string, unknown>)
            : undefined;
    return {
        ...extra,
        item_id: null,
        code: spec.code,
        reason: spec.reason ?? ErrorMap[errorCode].message,
        required_condition: spec.requiredCondition,
        recovery: spec.recovery,
    };
}

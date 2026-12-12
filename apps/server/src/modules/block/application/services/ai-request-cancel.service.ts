import { Injectable } from '@nestjs/common';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { AiRequestCancelEventRepository } from '../../infrastructure/repositories/ai-request-cancel-event.repository';
import { AiExperienceSessionRepository } from '../../infrastructure/repositories/ai-experience-session.repository';
import { AiExperienceRequestStatus } from '../../domain/enums/ai-experience-request-status.enum';
import { commitFailure } from '../utils/commit-failure';

// AI 서버가 사용자 중지를 기록하는 방식: status=failed, error.code=cancelled
const USER_CANCELLED_ERROR_CODE = 'cancelled';

/**
 * 활동 삭제 시 AI 요청 중단(스펙 4)과 늦은 commit 차단(스펙 3).
 * 중단 통지 기록과 commit 검사는 모두 experience_map 잠금 안에서 호출해, 삭제와 commit의 순서가 정해진다.
 */
@Injectable()
export class AiRequestCancelService {
    constructor(
        private readonly cancelEventRepository: AiRequestCancelEventRepository,
        private readonly aiExperienceSessionRepository: AiExperienceSessionRepository
    ) {}

    /** 활동 삭제 직전에 그 활동의 진행 중 요청마다 중단 통지를 기록한다. 새로 기록한 event_id를 돌려준다. */
    recordForActivityDeletion(userId: number, activityId: string): Promise<string[]> {
        return this.cancelEventRepository.insertForRunningRequests(userId, activityId);
    }

    /**
     * 활동이 삭제됐거나 사용자가 취소한 요청의 commit을 거절한다. 버전 검사보다 먼저 한다.
     * 둘 다 같은 HTTP 오류 코드(410 EXPERIENCE_MAP4101)이고 details.code로 구분한다.
     */
    async assertCommitAllowed(userId: number, requestId: string): Promise<void> {
        if (await this.cancelEventRepository.existsByUserIdAndRequestId(userId, requestId)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_REQUEST_ENDED, {
                code: 'ACTIVITY_DELETED',
                reason: '사용자가 이 요청의 활동을 삭제했습니다.',
                requiredCondition:
                    '삭제된 활동의 요청은 저장할 수 없습니다. 이 요청을 끝내야 합니다.',
                recovery: 'stop',
            });
        }
        const outcome = await this.aiExperienceSessionRepository.findRequestOutcome(
            userId,
            requestId
        );
        if (
            outcome?.status === AiExperienceRequestStatus.FAILED &&
            outcome.errorCode === USER_CANCELLED_ERROR_CODE
        ) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_REQUEST_ENDED, {
                code: 'REQUEST_CANCELLED',
                reason: '사용자가 이 요청을 취소했습니다.',
                requiredCondition: '취소된 요청은 저장할 수 없습니다. 이 요청을 끝내야 합니다.',
                recovery: 'stop',
            });
        }
    }
}

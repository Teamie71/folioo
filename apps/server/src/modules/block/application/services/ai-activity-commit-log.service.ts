import { Injectable } from '@nestjs/common';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { AiActivityCommitLogRepository } from '../../infrastructure/repositories/ai-activity-commit-log.repository';
import {
    AiActivityCommitLog,
    DeletedBlocksSnapshot,
    MovedBlocksSnapshot,
} from '../../domain/ai-activity-commit-log.entity';
import { ExperienceMeta } from '../../domain/experience-meta.entity';

export interface RecordActivityCommitInput {
    activityId: string;
    requestId: string;
    previousVersion: string;
    committedVersion: string;
    previousActivityVersion: string;
    committedActivityVersion: string;
    createdBlockIds: string[];
    updatedBlocks: Record<string, string | null>;
    deletedBlocks: DeletedBlocksSnapshot | null;
    movedBlocks: MovedBlocksSnapshot | null;
}

const REVERT_WINDOW_MS = 24 * 60 * 60 * 1000;

// 활동별 최신 AI 반영 1건의 되돌리기 기록. 다른 활동의 기록에는 영향을 주지 않는다.
@Injectable()
export class AiActivityCommitLogService {
    constructor(private readonly aiActivityCommitLogRepository: AiActivityCommitLogRepository) {}

    // 활동을 사용자가 직접 바꾸면 그 활동의 AI 반영은 되돌릴 수 없으므로 기록을 지운다.
    // 활동 버전 검사로도 막히지만, 만료까지 쓸 수 없는 기록으로 남기지 않는다.
    async discardByActivityIds(activityIds: string[]): Promise<void> {
        await this.aiActivityCommitLogRepository.deleteByBlockIds([...new Set(activityIds)]);
    }

    // 활동당 최신 1건만 남긴다. update하면 created_at이 그대로라 24시간 판정이 첫 커밋 기준이 되므로
    // 지우고 새로 넣는다.
    async record(userId: number, input: RecordActivityCommitInput): Promise<void> {
        await this.aiActivityCommitLogRepository.deleteByBlockIds([input.activityId]);
        const log = new AiActivityCommitLog();
        log.blockId = input.activityId;
        log.userId = userId;
        log.requestId = input.requestId;
        log.previousVersion = input.previousVersion;
        log.committedVersion = input.committedVersion;
        log.previousActivityVersion = input.previousActivityVersion;
        log.committedActivityVersion = input.committedActivityVersion;
        log.createdBlockIds = input.createdBlockIds;
        log.updatedBlocks = input.updatedBlocks;
        log.deletedBlocks = input.deletedBlocks;
        log.movedBlocks = input.movedBlocks;
        await this.aiActivityCommitLogRepository.save(log);
    }

    // 되돌리기 대상: 그 활동의 최신 기록이 이 요청이고, 24시간 이내여야 한다.
    // activity_id가 없는 예전 요청은 request_id로 찾는다(활동별 기록이라 request_id도 기록 1건을 가리킨다).
    async findRevertibleOrThrow(
        userId: number,
        requestId: string,
        activityId?: string
    ): Promise<AiActivityCommitLog> {
        const log = activityId
            ? await this.aiActivityCommitLogRepository.findByBlockId(activityId)
            : await this.aiActivityCommitLogRepository.findByUserIdAndRequestId(userId, requestId);
        if (!log || log.userId !== userId || log.requestId !== requestId || this.isExpired(log)) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_REVERT_EXPIRED);
        }
        return log;
    }

    // 활동별로 지금 되돌릴 수 있는 기록. 만료됐거나 AI 반영 뒤 활동이 바뀌었으면 빠진다.
    async findRevertibleByActivityId(
        userId: number,
        experienceMetas: ExperienceMeta[]
    ): Promise<Map<string, AiActivityCommitLog>> {
        const versionByActivityId = new Map(
            experienceMetas.map((meta) => [meta.blockId, meta.activityVersion])
        );
        const logs = await this.aiActivityCommitLogRepository.findAllByUserId(userId);
        const revertible = new Map<string, AiActivityCommitLog>();
        for (const log of logs) {
            if (
                !this.isExpired(log) &&
                versionByActivityId.get(log.blockId) === log.committedActivityVersion
            ) {
                revertible.set(log.blockId, log);
            }
        }
        return revertible;
    }

    private isExpired(log: AiActivityCommitLog): boolean {
        return Date.now() - log.createdAt.getTime() > REVERT_WINDOW_MS;
    }
}

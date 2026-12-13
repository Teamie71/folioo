import { Transactional } from 'typeorm-transactional';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiExperienceSession } from '../../domain/ai-experience-session.entity';
import { AiExperienceRequest } from '../../domain/ai-experience-request.entity';
import { AiExperienceRequestStatus } from '../../domain/enums/ai-experience-request-status.enum';

export interface LatestAiRequestRow {
    blockId: string;
    lastSeenRequestId: string | null;
    requestId: string;
    status: AiExperienceRequestStatus;
    leaseExpiresAt: Date | null;
    errorCode: string | null;
}

@Injectable()
export class AiExperienceSessionRepository {
    constructor(
        @InjectRepository(AiExperienceSession)
        private readonly aiExperienceSessionRepository: Repository<AiExperienceSession>
    ) {}

    @Transactional()
    async findByUserIdAndBlockId(
        userId: number,
        blockId: string,
        timeoutMs?: number
    ): Promise<AiExperienceSession | null> {
        if (timeoutMs !== undefined) await this.setQueryTimeout(timeoutMs);
        return this.aiExperienceSessionRepository.findOne({ where: { userId, blockId } });
    }

    private async setQueryTimeout(timeoutMs: number): Promise<void> {
        await this.aiExperienceSessionRepository.query(
            "SELECT set_config('lock_timeout', $1, true), set_config('statement_timeout', $1, true)",
            [String(timeoutMs)]
        );
    }

    async findRunningActivityIds(userId: number, activityIds: string[]): Promise<string[]> {
        if (activityIds.length === 0) {
            return [];
        }
        const rows = await this.aiExperienceSessionRepository
            .createQueryBuilder('s')
            .innerJoin(
                AiExperienceRequest,
                'r',
                'r.user_id = s.user_id AND r.session_id = s.session_id'
            )
            .select('DISTINCT s.block_id::text', 'blockId')
            .where('s.user_id = :userId', { userId })
            .andWhere('s.block_id = ANY(:activityIds::bigint[])', { activityIds })
            .andWhere('r.status = :running', { running: AiExperienceRequestStatus.RUNNING })
            .andWhere('(r.lease_expires_at IS NULL OR r.lease_expires_at > now())')
            .getRawMany<{ blockId: string }>();
        return rows.map((row) => row.blockId);
    }

    // AI 요청이 속한 세션의 활동 id. 요청이 없으면 null.
    async findRequestActivityId(userId: number, requestId: string): Promise<string | null> {
        const row = await this.aiExperienceSessionRepository
            .createQueryBuilder('s')
            .innerJoin(
                AiExperienceRequest,
                'r',
                'r.user_id = s.user_id AND r.session_id = s.session_id'
            )
            .select('s.block_id', 'blockId')
            .where('r.user_id = :userId', { userId })
            .andWhere('r.request_id = :requestId', { requestId })
            .getRawOne<{ blockId: string }>();
        return row ? String(row.blockId) : null;
    }

    // AI 요청의 상태와 오류 코드. 요청이 없으면(활동 삭제로 CASCADE 등) null.
    async findRequestOutcome(
        userId: number,
        requestId: string
    ): Promise<{ status: AiExperienceRequestStatus; errorCode: string | null } | null> {
        const rows: Array<{ status: AiExperienceRequestStatus; error_code: string | null }> =
            await this.aiExperienceSessionRepository.query(
                `SELECT status, error->>'code' AS error_code
                   FROM ai_experience_request
                  WHERE user_id = $1 AND request_id = $2`,
                [userId, requestId]
            );
        const [row] = rows;
        return row ? { status: row.status, errorCode: row.error_code } : null;
    }

    // 활동(세션)별 최신 요청 1건. 요청이 한 번도 없는 활동은 포함되지 않는다.
    findLatestRequests(userId: number, blockId?: string): Promise<LatestAiRequestRow[]> {
        const query = this.aiExperienceSessionRepository
            .createQueryBuilder('s')
            .innerJoin(
                AiExperienceRequest,
                'r',
                'r.user_id = s.user_id AND r.session_id = s.session_id'
            )
            .select('s.block_id', 'blockId')
            .addSelect('s.last_seen_request_id', 'lastSeenRequestId')
            .addSelect('r.request_id', 'requestId')
            .addSelect('r.status', 'status')
            .addSelect('r.lease_expires_at', 'leaseExpiresAt')
            .addSelect("r.error->>'code'", 'errorCode')
            .distinctOn(['s.block_id'])
            .where('s.user_id = :userId', { userId })
            .orderBy('s.block_id')
            .addOrderBy('r.created_at', 'DESC');
        if (blockId) {
            query.andWhere('s.block_id = :blockId', { blockId });
        }
        return query.getRawMany<LatestAiRequestRow>();
    }

    // active_gap은 AI 서버가 쓰는 칼럼이라 save() 대신 이 칼럼만 갱신한다.
    async updateLastSeenRequestId(
        userId: number,
        blockId: string,
        requestId: string
    ): Promise<void> {
        await this.aiExperienceSessionRepository.update(
            { userId, blockId },
            { lastSeenRequestId: requestId }
        );
    }

    @Transactional()
    async insertIgnoringConflict(entity: AiExperienceSession, timeoutMs?: number): Promise<void> {
        if (timeoutMs !== undefined) await this.setQueryTimeout(timeoutMs);
        await this.aiExperienceSessionRepository
            .createQueryBuilder()
            .insert()
            .values({
                userId: entity.userId,
                blockId: entity.blockId,
                sessionId: entity.sessionId,
            })
            .orIgnore()
            .execute();
    }
}

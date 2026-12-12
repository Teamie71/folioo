import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AiActivityCommitLog } from '../../domain/ai-activity-commit-log.entity';

@Injectable()
export class AiActivityCommitLogRepository {
    constructor(
        @InjectRepository(AiActivityCommitLog)
        private readonly aiActivityCommitLogRepository: Repository<AiActivityCommitLog>
    ) {}

    findByBlockId(blockId: string): Promise<AiActivityCommitLog | null> {
        return this.aiActivityCommitLogRepository.findOne({ where: { blockId } });
    }

    findByUserIdAndRequestId(
        userId: number,
        requestId: string
    ): Promise<AiActivityCommitLog | null> {
        return this.aiActivityCommitLogRepository.findOne({ where: { userId, requestId } });
    }

    findAllByUserId(userId: number): Promise<AiActivityCommitLog[]> {
        return this.aiActivityCommitLogRepository.find({ where: { userId } });
    }

    save(entity: AiActivityCommitLog): Promise<AiActivityCommitLog> {
        return this.aiActivityCommitLogRepository.save(entity);
    }

    async deleteByBlockIds(blockIds: string[]): Promise<void> {
        if (blockIds.length === 0) return;
        await this.aiActivityCommitLogRepository.delete({ blockId: In(blockIds) });
    }
}

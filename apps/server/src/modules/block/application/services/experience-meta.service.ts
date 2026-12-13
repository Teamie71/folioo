import { Injectable } from '@nestjs/common';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { ExperienceMetaRepository } from '../../infrastructure/repositories/experience-meta.repository';
import { BlockRepository } from '../../infrastructure/repositories/block.repository';
import { ExperienceMeta } from '../../domain/experience-meta.entity';
import { BlockKind } from '../../domain/enums/block-kind.enum';
import { commitFailure } from '../utils/commit-failure';

@Injectable()
export class ExperienceMetaService {
    constructor(
        private readonly experienceMetaRepository: ExperienceMetaRepository,
        private readonly blockRepository: BlockRepository
    ) {}

    async bumpActivityVersions(blockIds: string[]): Promise<void> {
        await this.experienceMetaRepository.incrementActivityVersions([...new Set(blockIds)]);
    }

    async findAllByBlockIds(blockIds: string[]): Promise<ExperienceMeta[]> {
        return this.experienceMetaRepository.findAllByBlockIds(blockIds);
    }

    // AI commit이 할당받은 활동의 현재 버전. 사용자의 활동이 아니거나 없으면(삭제 등) 요청을 끝내도록 stop.
    async getActivityVersionOrThrow(userId: number, activityId: string): Promise<string> {
        const block = await this.blockRepository.findByIdAndUserId(activityId, userId);
        const [meta] =
            block?.kind === BlockKind.EXPERIENCE
                ? await this.experienceMetaRepository.findAllByBlockIds([activityId])
                : [];
        if (!meta) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_ACTIVITY_NOT_FOUND, {
                code: 'ACTIVITY_NOT_FOUND',
                requiredCondition:
                    '할당된 활동이 있어야 합니다. 활동이 삭제되었으면 이 요청을 끝내야 합니다.',
                recovery: 'stop',
                extra: { activity_id: activityId },
            });
        }
        return meta.activityVersion;
    }

    // 새 형식 commit: 할당된 활동의 버전만 비교한다. 다른 활동의 변경으로 맵 버전만 달라졌으면 저장한다.
    async assertCommitActivityVersion(
        userId: number,
        activityId: string,
        baseActivityVersion: number,
        currentMapVersion: string
    ): Promise<void> {
        const currentActivityVersion = await this.getActivityVersionOrThrow(userId, activityId);
        if (currentActivityVersion !== String(baseActivityVersion)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT, {
                code: 'ACTIVITY_VERSION_CONFLICT',
                requiredCondition:
                    '최신 활동 내용과 두 버전을 다시 조회해 변경안을 다시 검증해야 합니다.',
                recovery: 'refresh',
                extra: {
                    activity_id: activityId,
                    currentActivityVersion: Number(currentActivityVersion),
                    currentMapVersion: Number(currentMapVersion),
                },
            });
        }
    }

    async assertEditActivityVersion(
        activityId: string,
        expectedActivityVersion: string
    ): Promise<void> {
        const [meta] = await this.experienceMetaRepository.findAllByBlockIds([activityId]);
        if (!meta || meta.activityVersion !== expectedActivityVersion) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT, {
                activityId,
                currentActivityVersion: meta?.activityVersion ?? null,
                expectedActivityVersion,
            });
        }
    }

    // revert: 이 활동이 AI 반영 직후 그대로일 때만 되돌린다. 다른 활동의 변경(맵 버전)은 보지 않는다.
    // 통과하면 현재 활동 버전을 돌려준다.
    async assertRevertActivityVersion(
        activityId: string,
        committedActivityVersion: string
    ): Promise<string> {
        const [meta] = await this.experienceMetaRepository.findAllByBlockIds([activityId]);
        if (!meta || meta.activityVersion !== committedActivityVersion) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT, {
                activity_id: activityId,
                currentActivityVersion: meta ? Number(meta.activityVersion) : null,
            });
        }
        return meta.activityVersion;
    }
}

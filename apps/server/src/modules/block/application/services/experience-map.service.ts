import { Injectable } from '@nestjs/common';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { ExperienceMapRepository } from '../../infrastructure/repositories/experience-map.repository';
import { ExperienceMap } from '../../domain/experience-map.entity';
import { commitFailure } from '../utils/commit-failure';

@Injectable()
export class ExperienceMapService {
    constructor(private readonly experienceMapRepository: ExperienceMapRepository) {}

    async tryFind(userId: number): Promise<ExperienceMap | null> {
        return this.experienceMapRepository.findByUserId(userId);
    }

    async findForUpdateOrThrow(userId: number): Promise<ExperienceMap> {
        const experienceMap = await this.experienceMapRepository.findByUserIdForUpdate(userId);
        if (!experienceMap) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_NOT_INITIALIZED);
        }
        return experienceMap;
    }

    async getOrCreate(userId: number): Promise<ExperienceMap> {
        const existing = await this.experienceMapRepository.findByUserId(userId);
        if (existing) {
            return existing;
        }

        const experienceMap = new ExperienceMap();
        experienceMap.userId = userId;
        experienceMap.mapVersion = '1';
        return this.experienceMapRepository.save(experienceMap);
    }

    // 수동 편집도 AI commit·revert와 같은 행을 먼저 잠가, 맵 버전과 활동 버전 갱신을 직렬화한다.
    async getOrCreateForUpdate(userId: number): Promise<ExperienceMap> {
        await this.experienceMapRepository.insertIfAbsent(userId);
        return this.findForUpdateOrThrow(userId);
    }

    assertVersion(experienceMap: ExperienceMap, expectedMapVersion: string): void {
        if (experienceMap.mapVersion !== expectedMapVersion) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT, {
                currentMapVersion: experienceMap.mapVersion,
                expectedMapVersion,
            });
        }
    }

    // 예전 형식 AI commit: 활동 버전이 없으므로 기존처럼 전체 맵 버전으로 검사한다.
    assertCommitMapVersion(experienceMap: ExperienceMap, baseMapVersion: number): void {
        if (experienceMap.mapVersion !== String(baseMapVersion)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT, {
                code: 'MAP_VERSION_CONFLICT',
                requiredCondition: '최신 맵과 두 버전을 다시 조회해 변경안을 다시 검증해야 합니다.',
                recovery: 'refresh',
                extra: { currentMapVersion: experienceMap.mapVersion },
            });
        }
    }

    async bumpVersion(experienceMap: ExperienceMap): Promise<ExperienceMap> {
        experienceMap.mapVersion = String(BigInt(experienceMap.mapVersion) + 1n);
        return this.experienceMapRepository.save(experienceMap);
    }
}

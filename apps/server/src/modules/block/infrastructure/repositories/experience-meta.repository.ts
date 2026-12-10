import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ExperienceMeta } from '../../domain/experience-meta.entity';

@Injectable()
export class ExperienceMetaRepository {
    constructor(
        @InjectRepository(ExperienceMeta)
        private readonly experienceMetaRepository: Repository<ExperienceMeta>
    ) {}

    save(experienceMeta: ExperienceMeta): Promise<ExperienceMeta> {
        return this.experienceMetaRepository.save(experienceMeta);
    }

    // 활동 버전을 원자적으로 1 올린다. 호출 전에 experience_map을 잠가 같은 사용자의 쓰기를 직렬화한다.
    // 이미 삭제된 활동은 매칭되지 않을 뿐이다.
    async incrementActivityVersions(blockIds: string[]): Promise<void> {
        if (blockIds.length === 0) return;
        await this.experienceMetaRepository.query(
            `UPDATE experience_meta
                SET activity_version = activity_version + 1
              WHERE block_id = ANY($1::bigint[])`,
            [blockIds]
        );
    }

    async findAllByBlockIds(blockIds: string[]): Promise<ExperienceMeta[]> {
        if (blockIds.length === 0) return [];
        return this.experienceMetaRepository.find({ where: { blockId: In(blockIds) } });
    }
}

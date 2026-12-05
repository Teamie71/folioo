import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExperienceRequestAttachment } from '../../domain/experience-request-attachment.entity';

@Injectable()
export class ExperienceRequestAttachmentRepository {
    constructor(
        @InjectRepository(ExperienceRequestAttachment)
        private readonly linkRepository: Repository<ExperienceRequestAttachment>
    ) {}

    findByRequest(userId: number, requestId: string): Promise<ExperienceRequestAttachment | null> {
        return this.linkRepository.findOne({ where: { userId, requestId } });
    }

    /**
     * 연결 행을 FOR UPDATE로 잠가 읽는다. 활동 삭제(cascade)와 겹쳐도 연결이 있는 동안에만
     * URL을 발급하게 한다. 트랜잭션 안에서, 첨부를 잠근 뒤에 호출한다.
     */
    findByRequestForUpdate(
        userId: number,
        requestId: string
    ): Promise<ExperienceRequestAttachment | null> {
        return this.linkRepository
            .createQueryBuilder('link')
            .setLock('pessimistic_write')
            .where('link.user_id = :userId', { userId })
            .andWhere('link.request_id = :requestId', { requestId })
            .getOne();
    }

    save(link: ExperienceRequestAttachment): Promise<ExperienceRequestAttachment> {
        return this.linkRepository.save(link);
    }
}

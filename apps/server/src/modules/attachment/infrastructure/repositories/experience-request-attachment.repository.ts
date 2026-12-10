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

    /** 요청에 연결된 첨부를 첨부한 순서대로 읽는다. */
    findAllByRequest(userId: number, requestId: string): Promise<ExperienceRequestAttachment[]> {
        return this.linkRepository.find({
            where: { userId, requestId },
            order: { position: 'ASC' },
        });
    }

    /**
     * 연결 행 하나를 FOR UPDATE로 잠가 읽는다. 활동 삭제(cascade)와 겹쳐도 연결이 있는 동안에만
     * 보관을 확정하게 한다. 트랜잭션 안에서, 첨부를 잠근 뒤에 호출한다.
     */
    findOneForUpdate(
        userId: number,
        requestId: string,
        attachmentId: string
    ): Promise<ExperienceRequestAttachment | null> {
        return this.linkRepository
            .createQueryBuilder('link')
            .setLock('pessimistic_write')
            .where('link.user_id = :userId', { userId })
            .andWhere('link.request_id = :requestId', { requestId })
            .andWhere('link.attachment_id = :attachmentId', { attachmentId })
            .getOne();
    }

    saveAll(links: ExperienceRequestAttachment[]): Promise<ExperienceRequestAttachment[]> {
        return this.linkRepository.save(links);
    }
}

import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Transactional } from 'typeorm-transactional';
import { BlockService } from '../services/block.service';
import { AiExperienceSessionService } from '../services/ai-experience-session.service';
import { ExperienceMapTicketService } from '../services/experience-map-ticket.service';
import { AiAgentUsageService } from '../services/ai-agent-usage.service';
import { IssueReadTicketResDTO, IssueTicketResDTO } from '../dtos/experience-map-ticket.dto';
import { AttachmentLinkService } from 'src/modules/attachment/application/services/attachment-link.service';

@Injectable()
export class ExperienceMapTicketFacade {
    constructor(
        private readonly blockService: BlockService,
        private readonly aiExperienceSessionService: AiExperienceSessionService,
        private readonly experienceMapTicketService: ExperienceMapTicketService,
        private readonly aiAgentUsageService: AiAgentUsageService,
        private readonly attachmentLinkService: AttachmentLinkService
    ) {}

    async issueTicket(
        userId: number,
        blockId: string,
        retryRequestId?: string,
        attachmentIds?: string[]
    ): Promise<IssueTicketResDTO> {
        await this.blockService.findExperienceOrThrow(blockId, userId);
        const session = await this.aiExperienceSessionService.getOrCreate(userId, blockId);
        const requestId = retryRequestId ?? randomUUID();
        return this.issueReservedTicket(
            userId,
            blockId,
            session.sessionId,
            requestId,
            attachmentIds
        );
    }

    /**
     * 사용 횟수 차감과 첨부 연결(FO-188)을 한 트랜잭션으로 처리한다. 첨부를 연결할 수 없으면 차감도 롤백된다.
     * 잠금 순서: 사용자(advisory) → 첨부 → 연결. 같은 사용자의 발급은 사용자 잠금으로 직렬화된다.
     */
    @Transactional()
    private async issueReservedTicket(
        userId: number,
        blockId: string,
        sessionId: string,
        requestId: string,
        attachmentIds?: string[]
    ): Promise<IssueTicketResDTO> {
        await this.aiAgentUsageService.lockUser(userId);
        const alreadyIssued = await this.aiAgentUsageService.hasReservation(userId, requestId);
        const attachmentId = await this.attachmentLinkService.prepareTicketAttachment(
            userId,
            requestId,
            blockId,
            attachmentIds,
            alreadyIssued
        );
        const linkedIds = attachmentId ? [attachmentId] : [];

        await this.aiAgentUsageService.consume(userId, requestId);
        const { ticket, expiresIn, expiresAt } = this.experienceMapTicketService.issueTicket(
            userId,
            sessionId,
            blockId,
            'turn',
            requestId,
            linkedIds
        );
        if (attachmentId) {
            await this.attachmentLinkService.saveTicketLink({
                userId,
                requestId,
                attachmentId,
                blockId,
                ticketExpiresAt: expiresAt,
            });
        }
        return IssueTicketResDTO.from(ticket, sessionId, requestId, expiresIn, linkedIds);
    }

    // 대화 내역 조회용. 한도를 차감하지 않으며, AI 서버는 이 티켓으로 턴을 실행하면 안 된다.
    async issueReadTicket(userId: number, blockId: string): Promise<IssueReadTicketResDTO> {
        await this.blockService.findExperienceOrThrow(blockId, userId);
        const session = await this.aiExperienceSessionService.getOrCreate(userId, blockId);
        const { ticket, expiresIn } = this.experienceMapTicketService.issueTicket(
            userId,
            session.sessionId,
            blockId,
            'read'
        );
        return IssueReadTicketResDTO.from(ticket, session.sessionId, expiresIn);
    }
}

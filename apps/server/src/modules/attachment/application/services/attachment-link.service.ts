import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transactional } from 'typeorm-transactional';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { ObjectStoragePort } from 'src/common/ports/object-storage.port';
import { AttachmentRepository } from '../../infrastructure/repositories/attachment.repository';
import { ExperienceRequestAttachmentRepository } from '../../infrastructure/repositories/experience-request-attachment.repository';
import { Attachment } from '../../domain/attachment.entity';
import { ExperienceRequestAttachment } from '../../domain/experience-request-attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import {
    ATTACHMENT_DOWNLOAD_URL_TTL_MS,
    ATTACHMENT_MAX_PER_REQUEST,
} from '../../domain/attachment-policy';
import { ResolveAttachmentResDTO } from '../dtos/attachment-resolve.dto';

/** AI 서버가 실패 응답을 보고 할 일. 경험정리 연동 스펙 3번의 recovery와 같은 값이다. */
type Recovery = 'stop' | 'retry';

/**
 * 경험정리 AI 요청(턴)과 첨부의 연결, AI 서버용 읽기 URL 발급 (FO-188).
 *
 * - 티켓 발급: 첨부를 확인하고 요청에 연결한다. 티켓 facade의 트랜잭션 안에서 호출되며
 *   연결과 사용 횟수 차감이 함께 커밋·롤백된다. 이때 첨부의 expires_at은 바꾸지 않는다.
 * - resolve: 연결된 첨부만 읽게 한다. URL 발급에 성공한 호출에서만 expires_at을 지워
 *   자동 삭제에서 뺀다.
 *
 * 잠금 순서: (티켓 facade의 사용자 advisory lock) → 첨부 → 연결.
 * 첨부 ID는 소문자로 저장되므로 비교 전에 소문자로 맞춘다.
 */
@Injectable()
export class AttachmentLinkService {
    private readonly logger = new Logger(AttachmentLinkService.name);

    constructor(
        private readonly attachmentRepository: AttachmentRepository,
        private readonly linkRepository: ExperienceRequestAttachmentRepository,
        private readonly objectStorage: ObjectStoragePort,
        private readonly configService: ConfigService
    ) {}

    /**
     * 티켓에 담을 첨부를 확인하고 잠근다. 첨부가 없으면 null.
     *
     * 같은 request_id의 재발급은 처음과 같은 활동·첨부일 때만 허용한다(첨부 추가·삭제·변경, 활동 변경 거절).
     * `alreadyIssued`는 이 request_id로 이미 티켓을 발급한 적이 있는지다.
     * 같은 사용자의 티켓 발급이 직렬화된 트랜잭션 안에서 호출해야 한다.
     */
    async prepareTicketAttachment(
        userId: number,
        requestId: string,
        blockId: string,
        attachmentIds: string[] | undefined,
        alreadyIssued: boolean
    ): Promise<string | null> {
        const ids = (attachmentIds ?? []).map((id) => id.toLowerCase());
        if (ids.length > ATTACHMENT_MAX_PER_REQUEST) {
            throw new BusinessException(ErrorCode.BAD_REQUEST);
        }
        const requested = ids[0] ?? null;
        if (requested && !this.isTicketEnabled()) {
            throw new BusinessException(ErrorCode.ATTACHMENT_TICKET_DISABLED);
        }

        const existing = await this.linkRepository.findByRequest(userId, requestId);
        const mismatch = existing
            ? existing.attachmentId !== requested || !sameId(existing.blockId, blockId)
            : requested !== null && alreadyIssued;
        if (mismatch) {
            throw new BusinessException(ErrorCode.ATTACHMENT_LINK_MISMATCH);
        }
        if (!requested) {
            return null;
        }

        const attachment = await this.attachmentRepository.findByIdAndUserIdForUpdate(
            requested,
            userId
        );
        if (!attachment) {
            throw new BusinessException(ErrorCode.ATTACHMENT_NOT_FOUND);
        }
        if (
            attachment.status === AttachmentStatus.DELETE_PENDING ||
            attachment.status === AttachmentStatus.DELETED
        ) {
            throw new BusinessException(ErrorCode.ATTACHMENT_GONE);
        }
        if (attachment.status !== AttachmentStatus.READY) {
            throw new BusinessException(ErrorCode.ATTACHMENT_INVALID_STATUS);
        }
        // READY의 expires_at은 전송하지 않은 파일의 자동 삭제 시각이다(NULL이면 이미 AI가 읽은 파일).
        // 잠금을 기다리는 동안 기한이 지날 수 있으므로 잠근 뒤의 현재 시각으로 확인한다.
        if (await this.attachmentRepository.isExpiredNow(attachment.id)) {
            throw new BusinessException(ErrorCode.ATTACHMENT_GONE);
        }
        return attachment.id;
    }

    /**
     * 연결을 저장한다. 이미 있으면 티켓 만료 시각만 늦춘다.
     * `ticketExpiresAt`은 발급한 티켓의 exp와 같거나 늦어야 한다(정리 작업이 이 시각까지 파일을 남긴다).
     */
    async saveTicketLink(params: {
        userId: number;
        requestId: string;
        attachmentId: string;
        blockId: string;
        ticketExpiresAt: Date;
    }): Promise<void> {
        const existing = await this.linkRepository.findByRequest(params.userId, params.requestId);
        if (existing) {
            if (existing.ticketExpiresAt.getTime() < params.ticketExpiresAt.getTime()) {
                existing.ticketExpiresAt = params.ticketExpiresAt;
                await this.linkRepository.save(existing);
            }
            return;
        }
        await this.linkRepository.save(ExperienceRequestAttachment.create(params));
    }

    /**
     * AI 서버가 요청에 연결된 첨부를 읽을 GET URL을 받는다. 여러 번 호출해도 결과가 같다.
     *
     * 1. 잠그지 않고 연결과 상태를 확인한다.
     * 2. URL을 서명한다. 실패하면 아무것도 바꾸지 않고 retry를 준다(GCS 호출 중에는 잠그지 않는다).
     * 3. 첨부 → 연결을 잠가 다시 확인하고 expires_at을 지워 보관을 확정한다. 이 확인에 실패하면
     *    만든 URL은 버린다.
     *
     * 유효한 티켓으로 시작한 요청이면 처리 중에 expires_at이 지나도 파일이 READY인 동안 읽을 수 있다.
     */
    async resolve(
        userId: number,
        requestId: string,
        attachmentId: string,
        now: Date = new Date()
    ): Promise<ResolveAttachmentResDTO> {
        const id = attachmentId.toLowerCase();
        const attachment = await this.attachmentRepository.findByIdAndUserId(id, userId);
        const link = attachment ? await this.linkRepository.findByRequest(userId, requestId) : null;
        const readable = assertResolvable(attachment, link, id);

        const expiresAt = new Date(now.getTime() + ATTACHMENT_DOWNLOAD_URL_TTL_MS);
        let url: string;
        try {
            url = await this.objectStorage.createDownloadUrl({
                objectKey: readable.objectKey,
                generation: readable.generation!,
                expiresAt,
            });
        } catch (error) {
            this.logger.error(
                `읽기 URL 서명 실패 (attachmentId=${readable.id})`,
                error instanceof Error ? error.stack : undefined
            );
            throw failure(ErrorCode.ATTACHMENT_STORAGE_FAILED, 'retry');
        }

        await this.retainLinkedAttachment(userId, requestId, id);
        return ResolveAttachmentResDTO.from(readable, url, expiresAt);
    }

    @Transactional()
    private async retainLinkedAttachment(
        userId: number,
        requestId: string,
        attachmentId: string
    ): Promise<void> {
        const attachment = await this.attachmentRepository.findByIdAndUserIdForUpdate(
            attachmentId,
            userId
        );
        // 활동이 삭제되면 연결이 cascade로 지워진다. 연결을 잠가 삭제와 겹쳐도 한쪽만 반영되게 한다.
        const link = attachment
            ? await this.linkRepository.findByRequestForUpdate(userId, requestId)
            : null;
        const readable = assertResolvable(attachment, link, attachmentId);
        if (readable.expiresAt !== null) {
            await this.attachmentRepository.clearExpiry(readable.id);
        }
    }

    /** AI 서버(FO-189)가 첨부 티켓을 지원하기 전에는 끈다. 기본값은 꺼짐이다. */
    private isTicketEnabled(): boolean {
        return this.configService.get<string>('ATTACHMENT_TICKET_ENABLED') === 'true';
    }
}

/** 요청에 연결된 READY 첨부인지 확인한다. 아니면 AI 서버가 구분할 수 있는 오류를 던진다. */
function assertResolvable(
    attachment: Attachment | null,
    link: ExperienceRequestAttachment | null,
    attachmentId: string
): Attachment {
    if (!attachment || !link || link.attachmentId !== attachmentId) {
        throw failure(ErrorCode.ATTACHMENT_LINK_NOT_FOUND, 'stop');
    }
    if (
        attachment.status === AttachmentStatus.DELETE_PENDING ||
        attachment.status === AttachmentStatus.DELETED
    ) {
        throw failure(ErrorCode.ATTACHMENT_GONE, 'stop');
    }
    if (attachment.status !== AttachmentStatus.READY) {
        throw failure(ErrorCode.ATTACHMENT_INVALID_STATUS, 'stop');
    }
    return attachment;
}

/** bigint 문자열 비교. '012'와 '12'처럼 표기만 다른 같은 id를 같게 본다. */
function sameId(a: string, b: string): boolean {
    return BigInt(a) === BigInt(b);
}

function failure(code: ErrorCode, recovery: Recovery): BusinessException {
    return new BusinessException(code, { recovery });
}

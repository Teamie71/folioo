import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transactional } from 'typeorm-transactional';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { ErrorMap } from 'src/common/exceptions/error-code';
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
import { ResolveAttachmentResDTO, ResolvedAttachmentResDTO } from '../dtos/attachment-resolve.dto';

/**
 * 경험정리 AI 요청(턴)과 첨부의 연결, AI 서버용 읽기 URL 발급 (FO-188, FO-233).
 *
 * - 티켓 발급: 첨부(최대 5개)를 확인하고 사용자가 첨부한 순서대로 요청에 연결한다. 티켓 facade의
 *   트랜잭션 안에서 호출되며 연결과 사용량 기록이 함께 커밋·롤백된다. 이때 첨부의 expires_at은 바꾸지 않는다.
 * - resolve: 연결된 첨부만 첨부한 순서대로 읽게 한다. 파일마다 따로 확인하고, URL 발급에 성공한
 *   파일만 expires_at을 지워 자동 삭제에서 뺀다.
 *
 * 잠금 순서: (티켓 facade의 사용자 advisory lock) → 첨부(id 순) → 연결.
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
     * 티켓에 담을 첨부를 확인하고 잠근다. 첨부한 순서대로 돌려주고, 없으면 빈 배열.
     *
     * 같은 request_id의 재발급은 처음과 같은 활동·첨부·순서일 때만 허용한다(추가·삭제·변경·순서 변경, 활동 변경 거절).
     * `alreadyIssued`는 이 request_id로 이미 티켓을 발급한 적이 있는지다.
     * 같은 사용자의 티켓 발급이 직렬화된 트랜잭션 안에서 호출해야 한다.
     */
    async prepareTicketAttachments(
        userId: number,
        requestId: string,
        blockId: string,
        attachmentIds: string[] | undefined,
        alreadyIssued: boolean
    ): Promise<string[]> {
        const ids = (attachmentIds ?? []).map((id) => id.toLowerCase());
        if (ids.length > ATTACHMENT_MAX_PER_REQUEST || new Set(ids).size !== ids.length) {
            throw new BusinessException(ErrorCode.BAD_REQUEST);
        }
        if (ids.length > 0 && !this.isTicketEnabled()) {
            throw new BusinessException(ErrorCode.ATTACHMENT_TICKET_DISABLED);
        }

        const existing = await this.linkRepository.findAllByRequest(userId, requestId);
        const mismatch =
            existing.length > 0
                ? !sameOrder(
                      existing.map((link) => link.attachmentId),
                      ids
                  ) || existing.some((link) => !sameId(link.blockId, blockId))
                : ids.length > 0 && alreadyIssued;
        if (mismatch) {
            throw new BusinessException(ErrorCode.ATTACHMENT_LINK_MISMATCH);
        }

        // 여러 행을 잠그므로 교착을 피하려고 id 순으로 잠근다.
        for (const id of [...ids].sort()) {
            await this.assertTicketable(userId, id);
        }
        return ids;
    }

    /**
     * 연결을 저장한다. 이미 있으면 티켓 만료 시각만 늦춘다. `attachmentIds`의 순서가 position이 된다.
     * `ticketExpiresAt`은 발급한 티켓의 exp와 같거나 늦어야 한다(정리 작업이 이 시각까지 파일을 남긴다).
     */
    async saveTicketLinks(params: {
        userId: number;
        requestId: string;
        attachmentIds: string[];
        blockId: string;
        ticketExpiresAt: Date;
    }): Promise<void> {
        if (params.attachmentIds.length === 0) {
            return;
        }
        const existing = await this.linkRepository.findAllByRequest(
            params.userId,
            params.requestId
        );
        if (existing.length > 0) {
            const extended = existing.filter(
                (link) => link.ticketExpiresAt.getTime() < params.ticketExpiresAt.getTime()
            );
            extended.forEach((link) => (link.ticketExpiresAt = params.ticketExpiresAt));
            if (extended.length > 0) {
                await this.linkRepository.saveAll(extended);
            }
            return;
        }
        await this.linkRepository.saveAll(
            params.attachmentIds.map((attachmentId, position) =>
                ExperienceRequestAttachment.create({
                    userId: params.userId,
                    requestId: params.requestId,
                    attachmentId,
                    position,
                    blockId: params.blockId,
                    ticketExpiresAt: params.ticketExpiresAt,
                })
            )
        );
    }

    /**
     * AI 서버가 요청에 연결된 첨부들의 GET URL을 받는다. 여러 번 호출해도 결과가 같고,
     * 이미 끝난 과거 요청도 연결·파일 상태가 유효하면 다시 받을 수 있다.
     *
     * 연결이 하나도 없으면(첨부 없는 요청, 활동 삭제로 연결이 지워진 요청) 요청 전체를 404(stop)로 거절한다.
     * 그 외에는 200이고, 파일마다 ok 또는 error(code, message, recovery)를 첨부한 순서대로 담는다.
     *
     * 파일별 처리:
     * 1. 잠그지 않고 상태를 확인한다.
     * 2. URL을 서명한다. 실패하면 그 파일은 바꾸지 않고 retry를 준다(GCS 호출 중에는 잠그지 않는다).
     * 3. 첨부 → 연결을 잠가 다시 확인하고 expires_at을 지워 보관을 확정한다. 이 확인에 실패하면 만든 URL은 버린다.
     */
    async resolve(
        userId: number,
        requestId: string,
        now: Date = new Date()
    ): Promise<ResolveAttachmentResDTO> {
        const links = await this.linkRepository.findAllByRequest(userId, requestId);
        if (links.length === 0) {
            throw new BusinessException(ErrorCode.ATTACHMENT_LINK_NOT_FOUND, { recovery: 'stop' });
        }
        const files: ResolvedAttachmentResDTO[] = [];
        for (const link of links) {
            files.push(await this.resolveIsolated(userId, requestId, link.attachmentId, now));
        }
        return ResolveAttachmentResDTO.of(files);
    }

    /**
     * 한 파일의 조회·보관 중 예외(DB 오류, 잠금 대기 3초 초과 등)가 나도 요청 전체를 실패시키지 않는다.
     * 보관 트랜잭션은 파일마다 따로라 실패한 파일만 롤백되고, 그 자리에 재시도 가능한 오류를 담는다.
     */
    private async resolveIsolated(
        userId: number,
        requestId: string,
        attachmentId: string,
        now: Date
    ): Promise<ResolvedAttachmentResDTO> {
        try {
            return await this.resolveOne(userId, requestId, attachmentId, now);
        } catch (error) {
            this.logger.error(
                `첨부 resolve 실패 (attachmentId=${attachmentId})`,
                error instanceof Error ? error.stack : undefined
            );
            return errorResult(attachmentId, ErrorCode.ATTACHMENT_STORAGE_FAILED);
        }
    }

    private async resolveOne(
        userId: number,
        requestId: string,
        attachmentId: string,
        now: Date
    ): Promise<ResolvedAttachmentResDTO> {
        const attachment = await this.attachmentRepository.findByIdAndUserId(attachmentId, userId);
        const unreadable = unreadableReason(attachment);
        if (unreadable || !attachment) {
            return errorResult(attachmentId, unreadable ?? ErrorCode.ATTACHMENT_LINK_NOT_FOUND);
        }

        const expiresAt = new Date(now.getTime() + ATTACHMENT_DOWNLOAD_URL_TTL_MS);
        let url: string;
        try {
            url = await this.objectStorage.createDownloadUrl({
                objectKey: attachment.objectKey,
                generation: attachment.generation!,
                expiresAt,
            });
        } catch (error) {
            this.logger.error(
                `읽기 URL 서명 실패 (attachmentId=${attachment.id})`,
                error instanceof Error ? error.stack : undefined
            );
            return errorResult(attachmentId, ErrorCode.ATTACHMENT_STORAGE_FAILED);
        }

        const retainFailure = await this.retainLinkedAttachment(userId, requestId, attachmentId);
        if (retainFailure) {
            return errorResult(attachmentId, retainFailure);
        }
        return ResolvedAttachmentResDTO.ok(attachment, url, expiresAt);
    }

    /** 보관을 확정한다. 그 사이 파일이 삭제되거나 연결이 사라졌으면 그 사유를 돌려준다. */
    @Transactional()
    private async retainLinkedAttachment(
        userId: number,
        requestId: string,
        attachmentId: string
    ): Promise<ErrorCode | null> {
        const attachment = await this.attachmentRepository.findByIdAndUserIdForUpdate(
            attachmentId,
            userId
        );
        // 활동이 삭제되면 연결이 cascade로 지워진다. 연결을 잠가 삭제와 겹쳐도 한쪽만 반영되게 한다.
        const link = attachment
            ? await this.linkRepository.findOneForUpdate(userId, requestId, attachmentId)
            : null;
        if (!attachment || !link) {
            return ErrorCode.ATTACHMENT_LINK_NOT_FOUND;
        }
        const unreadable = unreadableReason(attachment);
        if (unreadable) {
            return unreadable;
        }
        if (attachment.expiresAt !== null) {
            await this.attachmentRepository.clearExpiry(attachment.id);
        }
        return null;
    }

    /** 티켓에 담을 수 있는 READY 첨부인지 잠근 뒤 확인한다. */
    private async assertTicketable(userId: number, attachmentId: string): Promise<void> {
        const attachment = await this.attachmentRepository.findByIdAndUserIdForUpdate(
            attachmentId,
            userId
        );
        if (!attachment) {
            throw new BusinessException(ErrorCode.ATTACHMENT_NOT_FOUND);
        }
        const unreadable = unreadableReason(attachment);
        if (unreadable) {
            throw new BusinessException(unreadable);
        }
        // READY의 expires_at은 전송하지 않은 파일의 자동 삭제 시각이다(NULL이면 이미 AI가 읽은 파일).
        // 잠금을 기다리는 동안 기한이 지날 수 있으므로 잠근 뒤의 현재 시각으로 확인한다.
        if (await this.attachmentRepository.isExpiredNow(attachment.id)) {
            throw new BusinessException(ErrorCode.ATTACHMENT_GONE);
        }
    }

    /** AI 서버(FO-189)가 첨부 티켓을 지원하기 전에는 끈다. 기본값은 꺼짐이다. */
    private isTicketEnabled(): boolean {
        return this.configService.get<string>('ATTACHMENT_TICKET_ENABLED') === 'true';
    }
}

/** 읽을 수 없는 첨부면 그 사유. READY면 null. */
function unreadableReason(attachment: Attachment | null): ErrorCode | null {
    if (!attachment) {
        return null;
    }
    if (
        attachment.status === AttachmentStatus.DELETE_PENDING ||
        attachment.status === AttachmentStatus.DELETED
    ) {
        return ErrorCode.ATTACHMENT_GONE;
    }
    if (attachment.status !== AttachmentStatus.READY) {
        return ErrorCode.ATTACHMENT_INVALID_STATUS;
    }
    return null;
}

/** 파일별 실패 결과. 저장소 오류만 다시 시도할 수 있다. */
function errorResult(attachmentId: string, code: ErrorCode): ResolvedAttachmentResDTO {
    const recovery = code === ErrorCode.ATTACHMENT_STORAGE_FAILED ? 'retry' : 'stop';
    return ResolvedAttachmentResDTO.error(attachmentId, code, ErrorMap[code].message, recovery);
}

/** 첨부 목록과 순서가 모두 같은지 */
function sameOrder(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** bigint 문자열 비교. '012'와 '12'처럼 표기만 다른 같은 id를 같게 본다. */
function sameId(a: string, b: string): boolean {
    return BigInt(a) === BigInt(b);
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Transactional } from 'typeorm-transactional';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import {
    ObjectStoragePort,
    SignedUpload,
    StoredObjectMetadata,
} from 'src/common/ports/object-storage.port';
import { AttachmentRepository } from '../../infrastructure/repositories/attachment.repository';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import { matchesSignature } from '../../domain/attachment-signature';
import {
    ATTACHMENT_FILENAME_MAX_LENGTH,
    ATTACHMENT_HEAD_BYTES,
    ATTACHMENT_ISSUE_LIMIT_PER_HOUR,
    ATTACHMENT_ISSUE_WINDOW_MS,
    ATTACHMENT_MAX_ACTIVE_PENDING,
    ATTACHMENT_MAX_SIZE_BYTES,
    ATTACHMENT_PENDING_TTL_MS,
    ATTACHMENT_UNSENT_TTL_MS,
    ATTACHMENT_UPLOAD_URL_TTL_MS,
    isAllowedType,
    normalizeContentType,
} from '../../domain/attachment-policy';
import { AttachmentResDTO, AttachmentUploadResDTO } from '../dtos/attachment-upload.dto';

/**
 * 첨부 업로드 URL 발급과 업로드 확인 (FO-187).
 *
 * GCS와 DB는 한 트랜잭션으로 묶을 수 없다. GCS를 호출하는 동안 DB 트랜잭션을 열어 두지
 * 않고, 업로드는 GCS 확인 → DB READY 순서로 처리한다. 어긋난 상태는 complete 재호출과
 * 정리 작업(FO-190)으로 다시 맞춘다.
 */
@Injectable()
export class AttachmentService {
    private readonly logger = new Logger(AttachmentService.name);

    constructor(
        private readonly attachmentRepository: AttachmentRepository,
        private readonly objectStorage: ObjectStoragePort,
        private readonly configService: ConfigService
    ) {}

    async issueUpload(
        userId: number,
        params: { filename: string; contentType: string; sizeBytes: number },
        now: Date = new Date()
    ): Promise<AttachmentUploadResDTO> {
        if (!this.isUploadEnabled()) {
            throw new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_DISABLED);
        }

        // 일부 문자는 NFC 정규화 뒤에 길어지므로 저장할 값으로 길이를 다시 확인한다.
        const filename = params.filename.normalize('NFC').trim();
        const contentType = normalizeContentType(params.contentType);
        if (
            !filename ||
            [...filename].length > ATTACHMENT_FILENAME_MAX_LENGTH ||
            !isAllowedType(filename, contentType)
        ) {
            throw new BusinessException(ErrorCode.ATTACHMENT_UNSUPPORTED_TYPE);
        }
        if (params.sizeBytes > ATTACHMENT_MAX_SIZE_BYTES) {
            throw new BusinessException(ErrorCode.ATTACHMENT_SIZE_EXCEEDED);
        }

        const attachment = await this.reservePending(
            userId,
            filename,
            contentType,
            params.sizeBytes,
            now
        );

        // 커밋한 뒤 서명한다. URL 만료 시각은 upload_url_expires_at보다 늦지 않다.
        let upload: SignedUpload;
        try {
            upload = await this.objectStorage.createUploadUrl({
                objectKey: attachment.objectKey,
                contentType: attachment.contentType,
                sizeBytes: attachment.sizeBytes,
                expiresAt: attachment.uploadUrlExpiresAt,
            });
        } catch (error) {
            // PENDING 행은 업로드 기한이 지나면 정리 작업이 지운다.
            this.logger.error(
                `업로드 URL 서명 실패 (attachmentId=${attachment.id})`,
                error instanceof Error ? error.stack : undefined
            );
            throw new BusinessException(ErrorCode.ATTACHMENT_STORAGE_FAILED);
        }
        return AttachmentUploadResDTO.from(attachment, upload);
    }

    /**
     * 업로드를 확인하고 READY로 바꾼다. 여러 번 호출해도 안전하다.
     * 업로드 URL 발급을 꺼도 이미 발급한 업로드는 확인할 수 있다.
     */
    async completeUpload(
        userId: number,
        attachmentId: string,
        now: Date = new Date()
    ): Promise<AttachmentResDTO> {
        const attachment = await this.findOwnedOrThrow(userId, attachmentId);
        if (attachment.status === AttachmentStatus.READY) {
            return AttachmentResDTO.from(attachment);
        }
        this.assertCompletable(attachment, now);

        const metadata = await this.readMetadata(attachment);
        if (!metadata) {
            throw new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_NOT_FOUND);
        }
        if (!(await this.isUploadedFileValid(attachment, metadata))) {
            await this.attachmentRepository.markPendingForDeletion(attachment.id, now);
            throw new BusinessException(ErrorCode.ATTACHMENT_INVALID_FILE);
        }

        // 만료 검사와 보관 기한은 GCS 확인이 끝난 뒤의 DB 시각을 기준으로 한다.
        const expiresAt = await this.attachmentRepository.markReady(
            attachment.id,
            metadata.generation,
            ATTACHMENT_UNSENT_TTL_MS
        );
        if (expiresAt) {
            attachment.status = AttachmentStatus.READY;
            attachment.generation = metadata.generation;
            attachment.expiresAt = expiresAt;
            return AttachmentResDTO.from(attachment);
        }

        // 동시에 호출된 complete가 먼저 바꿨거나, 그사이 기한이 지났거나 만료·삭제 처리됐다.
        const latest = await this.findOwnedOrThrow(userId, attachmentId);
        if (latest.status === AttachmentStatus.READY) {
            return AttachmentResDTO.from(latest);
        }
        if (latest.status === AttachmentStatus.PENDING) {
            // PENDING인데 바뀌지 않았다면 UPDATE 시점에 이미 기한이 지났다.
            throw new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_EXPIRED);
        }
        throw new BusinessException(ErrorCode.ATTACHMENT_INVALID_STATUS);
    }

    @Transactional()
    private async reservePending(
        userId: number,
        filename: string,
        contentType: string,
        sizeBytes: number,
        now: Date
    ): Promise<Attachment> {
        if (!(await this.attachmentRepository.lockActiveUser(userId))) {
            throw new BusinessException(ErrorCode.DEACTIVATED_USER);
        }

        const issued = await this.attachmentRepository.countIssuedSince(
            userId,
            new Date(now.getTime() - ATTACHMENT_ISSUE_WINDOW_MS)
        );
        if (issued >= ATTACHMENT_ISSUE_LIMIT_PER_HOUR) {
            throw new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_RATE_LIMITED);
        }
        const pending = await this.attachmentRepository.countActivePending(userId, now);
        if (pending >= ATTACHMENT_MAX_ACTIVE_PENDING) {
            throw new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_RATE_LIMITED);
        }

        return this.attachmentRepository.save(
            Attachment.createPending({
                id: randomUUID(),
                userId,
                filename,
                contentType,
                sizeBytes,
                uploadUrlExpiresAt: new Date(now.getTime() + ATTACHMENT_UPLOAD_URL_TTL_MS),
                expiresAt: new Date(now.getTime() + ATTACHMENT_PENDING_TTL_MS),
            })
        );
    }

    private assertCompletable(attachment: Attachment, now: Date): void {
        if (attachment.status !== AttachmentStatus.PENDING) {
            throw new BusinessException(ErrorCode.ATTACHMENT_INVALID_STATUS);
        }
        if (attachment.isUploadExpired(now)) {
            throw new BusinessException(ErrorCode.ATTACHMENT_UPLOAD_EXPIRED);
        }
    }

    private async readMetadata(attachment: Attachment): Promise<StoredObjectMetadata | null> {
        try {
            return await this.objectStorage.getMetadata(attachment.objectKey);
        } catch (error) {
            this.logger.error(
                `업로드 확인 실패 (attachmentId=${attachment.id})`,
                error instanceof Error ? error.stack : undefined
            );
            throw new BusinessException(ErrorCode.ATTACHMENT_STORAGE_FAILED);
        }
    }

    /** 크기, Content-Type, 파일 앞부분이 발급 때 신고한 값과 맞는지 확인한다. */
    private async isUploadedFileValid(
        attachment: Attachment,
        metadata: StoredObjectMetadata
    ): Promise<boolean> {
        if (metadata.sizeBytes !== attachment.sizeBytes) {
            return false;
        }
        if (
            metadata.contentType !== null &&
            normalizeContentType(metadata.contentType) !== attachment.contentType
        ) {
            return false;
        }

        let head: Buffer;
        try {
            head = await this.objectStorage.readHead(
                attachment.objectKey,
                metadata.generation,
                Math.min(ATTACHMENT_HEAD_BYTES, attachment.sizeBytes)
            );
        } catch (error) {
            this.logger.error(
                `업로드 파일 읽기 실패 (attachmentId=${attachment.id})`,
                error instanceof Error ? error.stack : undefined
            );
            throw new BusinessException(ErrorCode.ATTACHMENT_STORAGE_FAILED);
        }
        return matchesSignature(attachment.contentType, head);
    }

    private async findOwnedOrThrow(userId: number, attachmentId: string): Promise<Attachment> {
        const attachment = await this.attachmentRepository.findByIdAndUserId(attachmentId, userId);
        if (!attachment) {
            throw new BusinessException(ErrorCode.ATTACHMENT_NOT_FOUND);
        }
        return attachment;
    }

    /** prod에서는 FO-190과 개인정보 검토가 끝날 때까지 끈다. 기본값은 꺼짐이다. */
    private isUploadEnabled(): boolean {
        return this.configService.get<string>('ATTACHMENT_UPLOAD_ENABLED') === 'true';
    }
}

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
    ATTACHMENT_LIST_DEFAULT_LIMIT,
    ATTACHMENT_LIST_MAX_LIMIT,
    ATTACHMENT_MAX_ACTIVE_PENDING,
    ATTACHMENT_MAX_SIZE_BYTES,
    ATTACHMENT_PENDING_TTL_MS,
    ATTACHMENT_UNSENT_TTL_MS,
    ATTACHMENT_UPLOAD_URL_TTL_MS,
    isAllowedType,
    normalizeContentType,
} from '../../domain/attachment-policy';
import { AttachmentResDTO, AttachmentUploadResDTO } from '../dtos/attachment-upload.dto';
import { AttachmentListResDTO } from '../dtos/attachment-list.dto';

/**
 * 첨부 업로드 URL 발급과 업로드 확인 (FO-187), 목록 조회·삭제·탈퇴 처리 (FO-190).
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
            throw this.fileTooLarge();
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

        // 제한 전에 발급한 업로드 URL로 올린 큰 파일을 막는다. GCS 크기는 신고한 크기와
        // 같아야 하므로 GCS를 확인하지 않고 신고한 크기로 판단한다.
        if (attachment.sizeBytes > ATTACHMENT_MAX_SIZE_BYTES) {
            await this.attachmentRepository.markPendingForDeletion(attachment.id, now);
            throw this.fileTooLarge();
        }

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

    /**
     * 사용자가 다시 쓸 수 있는 파일(READY, 보관 기한 안)을 최신순으로 돌려준다.
     * 업로드 중(PENDING)이거나 삭제한 파일은 보여 주지 않는다.
     */
    async listReady(
        userId: number,
        params: { cursor?: string; limit?: number }
    ): Promise<AttachmentListResDTO> {
        const limit = Math.min(
            Math.max(params.limit ?? ATTACHMENT_LIST_DEFAULT_LIMIT, 1),
            ATTACHMENT_LIST_MAX_LIMIT
        );
        const cursor = params.cursor ? decodeCursor(params.cursor) : null;
        const rows = await this.attachmentRepository.findReadyPage(userId, cursor, limit);
        const page = rows.slice(0, limit);
        const last = page.at(-1);
        const nextCursor =
            rows.length > limit && last
                ? encodeCursor({ createdAt: last.cursorCreatedAt, id: last.attachment.id })
                : null;
        return AttachmentListResDTO.from(
            page.map((row) => row.attachment),
            nextCursor
        );
    }

    /**
     * 파일을 삭제 대상으로 바꾼다. GCS 원본은 정리 작업이 지운다.
     * 이미 삭제 중이거나 삭제한 파일이면 그대로 성공한다(여러 번 호출해도 안전하다).
     * AI가 지금 쓰고 있으면 409(ATTACHMENT_IN_USE)로 거절한다.
     *
     * 잠금 순서: 첨부 → (연결·AI 요청은 잠그지 않고 읽기만 한다).
     * 티켓 발급도 첨부를 먼저 잠그므로, 삭제와 티켓 발급은 한쪽이 끝난 뒤에 다른 쪽이 상태를 본다.
     */
    @Transactional()
    async deleteAttachment(userId: number, attachmentId: string): Promise<void> {
        const attachment = await this.attachmentRepository.findByIdAndUserIdForUpdate(
            attachmentId.toLowerCase(),
            userId
        );
        if (!attachment) {
            throw new BusinessException(ErrorCode.ATTACHMENT_NOT_FOUND);
        }
        if (
            attachment.status === AttachmentStatus.DELETE_PENDING ||
            attachment.status === AttachmentStatus.DELETED
        ) {
            return;
        }
        if (await this.attachmentRepository.isInUse(attachment.id)) {
            throw new BusinessException(ErrorCode.ATTACHMENT_IN_USE);
        }
        await this.attachmentRepository.markForDeletion(attachment.id);
    }

    /**
     * 탈퇴: 사용자의 PENDING·READY 파일을 모두 삭제 대상으로 바꾼다. 바뀐 개수를 돌려준다.
     * 사용자를 비활성화한 트랜잭션 안에서 호출해야 한다. 비활성화가 롤백되면 같이 롤백된다.
     */
    @Transactional()
    async markAllForDeletionOnWithdrawal(userId: number): Promise<number> {
        return this.attachmentRepository.markAllForDeletionByUserId(userId);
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

    /** 파일당 최대 크기(100MB)를 넘었을 때의 400(ATTACHMENT4002). 프론트 안내용으로 최대 크기를 담는다. */
    private fileTooLarge(): BusinessException {
        return new BusinessException(ErrorCode.ATTACHMENT_FILE_TOO_LARGE, {
            max_size_bytes: ATTACHMENT_MAX_SIZE_BYTES,
        });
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

    /** prod에서는 개인정보 검토가 끝날 때까지 끈다(정리 작업 FO-190은 반영됨). 기본값은 꺼짐이다. */
    private isUploadEnabled(): boolean {
        return this.configService.get<string>('ATTACHMENT_UPLOAD_ENABLED') === 'true';
    }
}

type ListCursor = { createdAt: string; id: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `created_at::text` 형식(예: 2026-12-07 12:00:00.123456+09). DB가 받지 않는 값은 500이 되므로 여기서 400으로 거른다. */
const PG_TIMESTAMP_PATTERN =
    /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?)([+-]\d{2})(?::(\d{2}))?$/;

function isPostgresTimestamp(value: string): boolean {
    const match = PG_TIMESTAMP_PATTERN.exec(value);
    if (!match) {
        return false;
    }
    const [, date, time, offsetHours, offsetMinutes] = match;
    // PostgreSQL은 연도 0000과 ±16시간 이상의 시간대 오프셋을 받지 않는다(JS Date는 받는다).
    if (Number(date.slice(0, 4)) < 1 || Math.abs(Number(offsetHours)) > 15) {
        return false;
    }
    const iso = `${date}T${time}${offsetHours}:${offsetMinutes ?? '00'}`;
    const day = new Date(`${date}T00:00:00Z`);
    // 2026-02-30처럼 다음 달로 넘어가는 날짜도 거른다.
    return (
        !Number.isNaN(new Date(iso).getTime()) &&
        !Number.isNaN(day.getTime()) &&
        day.toISOString().startsWith(date)
    );
}

/** 목록 cursor: 마지막 행의 created_at(DB 문자열, 마이크로초 포함)과 id를 base64url JSON으로 감싼다. */
function encodeCursor(cursor: ListCursor): string {
    return Buffer.from(JSON.stringify([cursor.createdAt, cursor.id]), 'utf8').toString('base64url');
}

function decodeCursor(value: string): ListCursor {
    try {
        const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
        if (
            Array.isArray(parsed) &&
            parsed.length === 2 &&
            typeof parsed[0] === 'string' &&
            typeof parsed[1] === 'string' &&
            isPostgresTimestamp(parsed[0]) &&
            UUID_PATTERN.test(parsed[1])
        ) {
            return { createdAt: parsed[0], id: parsed[1] };
        }
    } catch {
        // 아래에서 잘못된 요청으로 처리한다.
    }
    throw new BusinessException(ErrorCode.BAD_REQUEST);
}

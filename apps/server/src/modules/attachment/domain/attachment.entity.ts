import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { AttachmentStatus } from './enums/attachment-status.enum';

/**
 * 첨부파일 원본의 메타데이터. 원본은 GCS의 `object_key`에 있다.
 *
 * 파일은 활동이 아니라 사용자에게 속한다. 기능별 사용 관계는 연결 테이블에 둔다(FO-188).
 * 삭제 전에 object_key를 잃지 않도록 users를 cascade로 참조하지 않는다.
 */
@Entity('attachment')
export class Attachment {
    @PrimaryColumn({ type: 'uuid' })
    id: string;

    @Column({ name: 'user_id', type: 'int' })
    userId: number;

    /** `attachments/{id}`. 파일명은 개인정보일 수 있어 경로에 넣지 않는다. */
    @Column({ name: 'object_key', type: 'text' })
    objectKey: string;

    /** complete에서 확인한 GCS generation. bigint라 문자열로 다룬다. */
    @Column({ type: 'bigint', nullable: true })
    generation: string | null;

    /** DELETED가 되면 비운다. */
    @Column({ type: 'varchar', length: 255, nullable: true })
    filename: string | null;

    @Column({ name: 'content_type', type: 'varchar', length: 100 })
    contentType: string;

    @Column({ name: 'size_bytes', type: 'int' })
    sizeBytes: number;

    @Column({ type: 'varchar', length: 20, default: AttachmentStatus.PENDING })
    status: AttachmentStatus;

    @Column({ name: 'upload_url_expires_at', type: 'timestamptz' })
    uploadUrlExpiresAt: Date;

    /** PENDING: 업로드 기한, READY: 전송하지 않은 파일의 자동 삭제 시각, NULL: 만료 없음 */
    @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
    expiresAt: Date | null;

    @Column({ name: 'next_delete_at', type: 'timestamptz', nullable: true })
    nextDeleteAt: Date | null;

    @Column({ name: 'delete_attempts', type: 'int', default: 0 })
    deleteAttempts: number;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;

    static objectKeyOf(id: string): string {
        return `attachments/${id}`;
    }

    static createPending(params: {
        id: string;
        userId: number;
        filename: string;
        contentType: string;
        sizeBytes: number;
        uploadUrlExpiresAt: Date;
        expiresAt: Date;
    }): Attachment {
        const attachment = new Attachment();
        attachment.id = params.id;
        attachment.userId = params.userId;
        attachment.objectKey = Attachment.objectKeyOf(params.id);
        attachment.generation = null;
        attachment.filename = params.filename;
        attachment.contentType = params.contentType;
        attachment.sizeBytes = params.sizeBytes;
        attachment.status = AttachmentStatus.PENDING;
        attachment.uploadUrlExpiresAt = params.uploadUrlExpiresAt;
        attachment.expiresAt = params.expiresAt;
        attachment.nextDeleteAt = null;
        attachment.deleteAttempts = 0;
        return attachment;
    }

    isUploadExpired(now: Date): boolean {
        return this.expiresAt !== null && this.expiresAt.getTime() <= now.getTime();
    }
}

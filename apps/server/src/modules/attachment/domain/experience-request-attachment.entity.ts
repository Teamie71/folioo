import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * 경험정리 AI 요청(턴)과 첨부의 연결 (FO-188).
 *
 * 티켓을 발급할 때 만들고, AI 서버의 resolve는 이 연결이 있는 첨부만 읽게 한다.
 * 턴당 첨부는 최대 5개이고(FO-233), 사용자가 첨부한 순서를 position(0부터)으로 저장한다.
 * 활동이 삭제되면 연결만 cascade로 지워진다(attachment와 GCS 원본은 유지).
 */
@Entity('experience_request_attachment')
export class ExperienceRequestAttachment {
    @PrimaryColumn({ name: 'user_id', type: 'int' })
    userId: number;

    @PrimaryColumn({ name: 'request_id', type: 'uuid' })
    requestId: string;

    @PrimaryColumn({ name: 'attachment_id', type: 'uuid' })
    attachmentId: string;

    /** 요청 안에서 사용자가 첨부한 순서(0부터). 티켓 aids와 resolve 결과가 이 순서를 따른다. */
    @Column({ name: 'position', type: 'smallint' })
    position: number;

    /** 활동(EXPERIENCE 블록) id. bigint라 문자열로 다룬다. */
    @Column({ name: 'block_id', type: 'bigint' })
    blockId: string;

    /** 이 연결로 발급한 마지막 티켓의 만료 시각 */
    @Column({ name: 'ticket_expires_at', type: 'timestamptz' })
    ticketExpiresAt: Date;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;

    static create(params: {
        userId: number;
        requestId: string;
        attachmentId: string;
        position: number;
        blockId: string;
        ticketExpiresAt: Date;
    }): ExperienceRequestAttachment {
        const link = new ExperienceRequestAttachment();
        link.userId = params.userId;
        link.requestId = params.requestId;
        link.attachmentId = params.attachmentId;
        link.position = params.position;
        link.blockId = params.blockId;
        link.ticketExpiresAt = params.ticketExpiresAt;
        return link;
    }
}

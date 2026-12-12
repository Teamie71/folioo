import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export enum CancelDeliveryStatus {
    PENDING = 'PENDING',
    DELIVERED = 'DELIVERED',
    GAVE_UP = 'GAVE_UP',
}

export const CANCEL_REASON_ACTIVITY_DELETED = 'activity_deleted';

// 활동 삭제 시 AI 요청 중단 통지 outbox (FO-219 스키마, FO-235부터 사용).
// 활동을 지우면 block → session → request가 CASCADE로 사라지므로 삭제 트랜잭션에서 먼저 기록한다.
// block·session·request에 FK가 없어 삭제 뒤에도 남고, 늦게 도착한 commit을 막는 근거로도 쓴다.
@Entity('ai_request_cancel_event')
@Index(['userId', 'requestId'], { unique: true })
export class AiRequestCancelEvent {
    @PrimaryColumn({ name: 'event_id', type: 'uuid' })
    eventId: string;

    @Column({ name: 'user_id' })
    userId: number;

    @Column({ name: 'request_id', type: 'uuid' })
    requestId: string;

    @Column({ name: 'session_id', type: 'uuid' })
    sessionId: string;

    @Column({ name: 'block_id', type: 'bigint' })
    blockId: string;

    @Column({ type: 'varchar', length: 30, default: CANCEL_REASON_ACTIVITY_DELETED })
    reason: string;

    @Column({
        name: 'delivery_status',
        type: 'varchar',
        length: 20,
        default: CancelDeliveryStatus.PENDING,
    })
    deliveryStatus: CancelDeliveryStatus;

    @Column({ type: 'int', default: 0 })
    attempts: number;

    @Column({ name: 'next_attempt_at', type: 'timestamptz' })
    nextAttemptAt: Date;

    @Column({ name: 'last_error', type: 'text', nullable: true })
    lastError: string | null;

    @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
    deliveredAt: Date | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;
}

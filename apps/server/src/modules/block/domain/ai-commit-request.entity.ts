import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('ai_commit_request')
@Index(['createdAt'])
@Index(['requestId'])
export class AiCommitRequest {
    @PrimaryColumn({ name: 'user_id' })
    userId: number;

    @PrimaryColumn({ name: 'request_id', type: 'uuid' })
    requestId: string;

    // 같은 request_id 재전송이 같은 활동인지 대조한다. 활동 삭제 뒤에도 결과를 조회할 수 있게 FK는 두지 않는다.
    // FO-234 이전 요청은 NULL이다.
    @Column({ name: 'block_id', type: 'bigint', nullable: true })
    blockId: string | null;

    @Column({ name: 'items_hash', type: 'char', length: 64 })
    itemsHash: string;

    @Column({ type: 'jsonb' })
    result: Record<string, unknown>;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}

import { Column, CreateDateColumn, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { User } from '../../user/domain/user.entity';
import { DeletedBlocksSnapshot } from './ai-activity-commit-log.entity';

// 사용자당 1건이던 되돌리기 기록. FO-234부터 읽거나 쓰지 않는다(ai_activity_commit_log로 대체).
// 배포 중 구버전 서버가 쓰므로 테이블은 남겨 두고, FO-237에서 이 엔티티와 함께 지운다.
@Entity('ai_commit_log')
export class AiCommitLog {
    @PrimaryColumn({ name: 'user_id' })
    userId: number;

    @OneToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ name: 'request_id', type: 'uuid' })
    requestId: string;

    @Column({ name: 'previous_version', type: 'bigint' })
    previousVersion: string;

    @Column({ name: 'committed_version', type: 'bigint' })
    committedVersion: string;

    @Column({ name: 'created_block_ids', type: 'bigint', array: true })
    createdBlockIds: string[];

    @Column({ name: 'updated_blocks', type: 'jsonb', nullable: true })
    updatedBlocks: Record<string, unknown> | null;

    @Column({ name: 'deleted_blocks', type: 'jsonb', nullable: true })
    deletedBlocks: DeletedBlocksSnapshot | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}

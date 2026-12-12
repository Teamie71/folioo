import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryColumn,
} from 'typeorm';
import { Block } from './block.entity';
import { BlockKind } from './enums/block-kind.enum';

export interface DeletedBlockSnapshot {
    id: string;
    parentId: string;
    level: number;
    kind: BlockKind;
    position: number;
    content: string | null;
    placeholder: string | null;
    createdAt: string;
}

// AI 커밋이 삭제한 블록(하위 트리 포함)과, 삭제 직전 부모별 자식 순서.
// 되돌리기 시 같은 id로 다시 넣고 형제 순서를 이 목록대로 맞춘다.
export interface DeletedBlocksSnapshot {
    blocks: DeletedBlockSnapshot[];
    siblingOrderByParentId: Record<string, string[]>;
}

// AI 커밋이 옮긴 블록의 이동 전 부모와 단계. 하위 블록의 단계는 이동한 블록과 같은 차이만큼 바뀐다.
export interface MovedBlockSnapshot {
    id: string;
    fromParentId: string;
    fromLevel: number;
}

// moves는 실행 순서대로 저장하고, 되돌리기는 역순으로 돌린다. 이동 없이 추가·삭제만 한 커밋은 빈 배열이다.
// siblingOrderByParentId는 이번 커밋이 자식을 바꾼 기존 부모(추가·이동·삭제)의 커밋 전 자식 순서다.
export interface MovedBlocksSnapshot {
    moves: MovedBlockSnapshot[];
    siblingOrderByParentId: Record<string, string[]>;
}

// 활동별 최신 AI 반영 1건의 되돌리기 기록 (FO-219 스키마, FO-234부터 사용).
// 사용자당 1건이던 ai_commit_log를 대체한다. 다른 활동에 AI가 반영해도 이 활동의 기록은 남는다.
@Entity('ai_activity_commit_log')
@Index(['userId'])
@Index(['createdAt'])
export class AiActivityCommitLog {
    @PrimaryColumn({ name: 'block_id', type: 'bigint' })
    blockId: string;

    @Column({
        name: 'block_kind',
        type: 'enum',
        enum: BlockKind,
        enumName: 'block_kind_enum',
        default: BlockKind.EXPERIENCE,
    })
    blockKind: BlockKind;

    // 단방향 ManyToOne(팀 규칙). 활동당 1건은 PK(block_id)가 보장한다.
    @ManyToOne(() => Block, { onDelete: 'CASCADE' })
    @JoinColumn([
        { name: 'block_id', referencedColumnName: 'id' },
        { name: 'block_kind', referencedColumnName: 'kind' },
    ])
    block: Block;

    @Column({ name: 'user_id' })
    userId: number;

    @Column({ name: 'request_id', type: 'uuid' })
    requestId: string;

    @Column({ name: 'previous_version', type: 'bigint' })
    previousVersion: string;

    @Column({ name: 'committed_version', type: 'bigint' })
    committedVersion: string;

    @Column({ name: 'previous_activity_version', type: 'bigint' })
    previousActivityVersion: string;

    @Column({ name: 'committed_activity_version', type: 'bigint' })
    committedActivityVersion: string;

    @Column({ name: 'created_block_ids', type: 'bigint', array: true })
    createdBlockIds: string[];

    @Column({ name: 'updated_blocks', type: 'jsonb', nullable: true })
    updatedBlocks: Record<string, string | null> | null;

    @Column({ name: 'deleted_blocks', type: 'jsonb', nullable: true })
    deletedBlocks: DeletedBlocksSnapshot | null;

    @Column({ name: 'moved_blocks', type: 'jsonb', nullable: true })
    movedBlocks: MovedBlocksSnapshot | null;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;
}

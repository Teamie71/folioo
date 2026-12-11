import { Injectable } from '@nestjs/common';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import {
    Block,
    BLOCK_CONTENT_MAX_LENGTH,
    BLOCK_MAX_LEVEL,
    BLOCK_NAME_MAX_LENGTH,
} from '../../domain/block.entity';
import { BlockKind, EXPERIENCE_SECTION_KINDS } from '../../domain/enums/block-kind.enum';
import {
    BLOCK_KIND_TO_SECTION_KIND,
    SECTION_KIND_LABEL,
    SECTION_KIND_TO_BLOCK_KIND,
} from '../../domain/enums/section-kind.enum';
import { findSlotPlaceholder } from '../../domain/templates/template-catalog';
import { BlockService } from './block.service';
import { BlockKindRepository } from '../../infrastructure/repositories/block-kind.repository';
import { BlockRepository } from '../../infrastructure/repositories/block.repository';
import { isUniqueViolation } from '../utils/typeorm-error.util';
import { commitFailure, withFailedItem } from '../utils/commit-failure';
import {
    CommitAppliedItemResDTO,
    CommitItemAction,
    CommitItemReqDTO,
    CommitPlacement,
} from '../dtos/experience-map-commit.dto';
import {
    DeletedBlocksSnapshot,
    MovedBlockSnapshot,
    MovedBlocksSnapshot,
} from '../../domain/ai-activity-commit-log.entity';

export interface BlockCommitOptions {
    // 할당된 활동. 활동 버전을 보내는 새 형식 요청에만 있다. 있으면 모든 작업이 이 활동 안이어야 한다.
    activityId: string | null;
    // 새 형식 요청은 삭제에도 사용자의 명시적 요청을 요구한다. 예전 형식은 기존처럼 근거 없이 삭제한다.
    requireExplicitRequestForDelete: boolean;
}

export interface BlockCommitResult {
    applied: CommitAppliedItemResDTO[];
    createdBlockIds: string[];
    updatedBlocksPreviousContent: Record<string, string | null>;
    deletedBlocks: DeletedBlocksSnapshot | null;
    movedBlocks: MovedBlocksSnapshot | null;
    // 이번 commit이 바꾼 활동. 작업은 모두 한 활동 안에서만 허용한다.
    experienceId: string;
}

// 한 요청을 처리하는 동안의 인메모리 트리와 되돌리기 기록
interface CommitState {
    userId: number;
    options: BlockCommitOptions;
    blockById: Map<string, Block>;
    blockByItemId: Map<string, Block>;
    dirtyBlocks: Set<Block>;
    applied: CommitAppliedItemResDTO[];
    createdBlockIds: Set<string>;
    updatedBlocksPreviousContent: Record<string, string | null>;
    deleted: DeletedBlocksSnapshot;
    moves: MovedBlockSnapshot[];
    // 이번 요청이 자식을 바꾼 기존 부모의, 요청 전 자식 순서
    originalOrderByParentId: Record<string, string[]>;
    experienceId: string | null;
}

const EXPERIENCE_LEVEL = 2;
const CATEGORY_LEVEL = 3;
const ADD_LEVEL_CONTENT_MIN = 4;

@Injectable()
export class BlockCommitService {
    constructor(
        private readonly blockService: BlockService,
        private readonly blockRepository: BlockRepository,
        private readonly blockKindRepository: BlockKindRepository
    ) {}

    async execute(
        userId: number,
        items: CommitItemReqDTO[],
        allBlocks: Block[],
        options: BlockCommitOptions = { activityId: null, requireExplicitRequestForDelete: false }
    ): Promise<BlockCommitResult> {
        this.assertTopologicalOrder(items);

        const state: CommitState = {
            userId,
            options,
            blockById: new Map(allBlocks.map((block) => [block.id, block])),
            blockByItemId: new Map(),
            dirtyBlocks: new Set(),
            applied: [],
            createdBlockIds: new Set(),
            updatedBlocksPreviousContent: {},
            deleted: { blocks: [], siblingOrderByParentId: {} },
            moves: [],
            originalOrderByParentId: {},
            experienceId: options.activityId,
        };

        for (const item of items) {
            try {
                await this.applyItem(state, item);
            } catch (error) {
                throw withFailedItem(error, item.item_id);
            }
        }

        const deletedIds = new Set(state.deleted.blocks.map((block) => block.id));
        await this.flushDirtyBlocks(state, deletedIds);
        // parent_id CASCADE로 하위 트리도 함께 지워진다.
        await this.blockRepository.deleteByIds([...deletedIds]);

        return {
            applied: state.applied,
            createdBlockIds: [...state.createdBlockIds],
            updatedBlocksPreviousContent: state.updatedBlocksPreviousContent,
            deletedBlocks: state.deleted.blocks.length > 0 ? state.deleted : null,
            // 이동이 없어도 추가로 형제가 밀린 부모의 순서를 남긴다. 되돌리기가 생성분만 지우면 빈 위치가 남아
            // 다음 추가가 기존 형제와 같은 position을 받는다.
            movedBlocks:
                state.moves.length > 0 || Object.keys(state.originalOrderByParentId).length > 0
                    ? {
                          moves: state.moves,
                          siblingOrderByParentId: state.originalOrderByParentId,
                      }
                    : null,
            experienceId: state.experienceId as string,
        };
    }

    private async applyItem(state: CommitState, item: CommitItemReqDTO): Promise<void> {
        switch (item.action) {
            case CommitItemAction.ADD: {
                const block = await this.processAdd(state, item);
                state.createdBlockIds.add(block.id);
                this.pushApplied(state, item, block);
                return;
            }
            case CommitItemAction.UPDATE: {
                const target = this.resolveTarget(state, item);
                this.applyUpdate(state, item, target);
                this.pushApplied(state, item, target);
                return;
            }
            case CommitItemAction.DELETE: {
                const target = this.resolveTarget(state, item);
                // 삭제하면 blockById에서 빠지므로 경로(삭제 전 경로)는 먼저 만든다.
                const path = this.appliedPath(state, target);
                this.applyDelete(state, item, target);
                state.applied.push(
                    CommitAppliedItemResDTO.of(item.item_id, item.action, target.id, path)
                );
                return;
            }
            case CommitItemAction.MOVE: {
                const target = this.resolveTarget(state, item);
                await this.applyMove(state, item, target);
                this.pushApplied(state, item, target);
                return;
            }
        }
    }

    private pushApplied(state: CommitState, item: CommitItemReqDTO, block: Block): void {
        state.applied.push(
            CommitAppliedItemResDTO.of(
                item.item_id,
                item.action,
                block.id,
                this.appliedPath(state, block)
            )
        );
    }

    // applied[].path. 새 형식 요청(활동 버전 포함)은 스펙 1.1~1.5대로 그룹부터 대상 블록 자신까지,
    // 예전 형식은 지금 AI가 쓰는 형식(활동부터 부모까지)을 유지한다.
    // 모든 AI 요청이 새 형식으로 바뀌면 이 분기와 buildLegacyPath를 지운다.
    private appliedPath(state: CommitState, block: Block): string {
        return state.options.activityId !== null
            ? this.buildPath(block, state.blockById)
            : this.buildLegacyPath(block, state.blockById);
    }

    private assertTopologicalOrder(items: CommitItemReqDTO[]): void {
        const failure = () =>
            commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, {
                code: 'INVALID_ITEM_ORDER',
                requiredCondition:
                    'item_id는 요청 안에서 유일하고, parent_item_id는 앞선 add 작업을 가리켜야 합니다.',
                recovery: 'repair',
            });
        const itemIds = new Set(items.map((item) => item.item_id));
        if (itemIds.size !== items.length) {
            throw failure();
        }

        const seen = new Set<string>();
        for (const item of items) {
            if (item.parent_item_id && !seen.has(item.parent_item_id)) {
                throw failure();
            }
            seen.add(item.item_id);
        }
    }

    // ---------- add ----------

    private async processAdd(state: CommitState, item: CommitItemReqDTO): Promise<Block> {
        const parent = this.resolveParent(state, item);
        if (parent.level < EXPERIENCE_LEVEL) {
            throw this.activityChangeNotAllowed();
        }
        this.assertInActivity(state, parent);
        const { level, kind } = this.resolveAddLevelAndKind(parent, item, state.blockById);
        const isUserCategory = level === CATEGORY_LEVEL && kind === BlockKind.CONTENT;
        const content = this.resolveAddContent(item, isUserCategory);
        if (isUserCategory) {
            this.assertNameValid(content, BLOCK_CONTENT_MAX_LENGTH, 'repair');
        } else {
            this.assertContentValid(content);
        }
        const placeholder = this.resolvePlaceholder(item.slot_id);
        const isSectionKind = EXPERIENCE_SECTION_KINDS.includes(kind);

        const siblings = this.getSiblings(parent.id, state.blockById);
        this.rememberOriginalOrder(state, parent.id);
        const block = new Block();
        block.userId = state.userId;
        block.parent = parent;
        block.parentId = parent.id;
        block.level = level;
        block.kind = kind;
        block.content = isSectionKind ? null : (content ?? null);
        block.placeholder = placeholder;

        const targetPosition = this.resolvePlacement(siblings, item);
        this.blockService.insertAtPosition(siblings, block, targetPosition);
        for (const sibling of siblings) {
            state.dirtyBlocks.add(sibling);
        }

        // 위의 형제 목록 기반 중복 체크(resolveAddLevelAndKind)는 같은 요청 안의
        // in-memory 스냅샷만 보므로, 동시 요청 경쟁 조건은 DB의
        // idx_block_unique_section_per_parent 위반(23505)을 잡아 createBlock/moveBlock과
        // 동일하게 BLOCK_SECTION_ALREADY_EXISTS로 변환한다(원인이 같으면 에러코드도 같아야 한다).
        let savedBlock: Block;
        try {
            savedBlock = await this.blockRepository.save(block);
        } catch (error) {
            if (isSectionKind && isUniqueViolation(error)) {
                throw new BusinessException(ErrorCode.BLOCK_SECTION_ALREADY_EXISTS);
            }
            throw error;
        }
        state.blockById.set(savedBlock.id, savedBlock);
        state.blockByItemId.set(item.item_id, savedBlock);
        return savedBlock;
    }

    // 3단계: section_kind가 있으면 기본 카테고리, 없으면 사용자 카테고리(CONTENT). 4·5단계: CONTENT.
    private resolveAddLevelAndKind(
        parent: Block,
        item: CommitItemReqDTO,
        blockById: Map<string, Block>
    ): { level: number; kind: BlockKind } {
        const level = parent.level + 1;

        if (level === CATEGORY_LEVEL) {
            if (parent.kind !== BlockKind.EXPERIENCE) {
                throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY);
            }
            if (!item.section_kind) {
                return { level, kind: BlockKind.CONTENT };
            }
            const kind = SECTION_KIND_TO_BLOCK_KIND[item.section_kind];
            const siblings = this.getSiblings(parent.id, blockById);
            if (siblings.some((sibling) => sibling.kind === kind)) {
                throw new BusinessException(ErrorCode.BLOCK_SECTION_ALREADY_EXISTS);
            }
            return { level, kind };
        }

        if (level >= ADD_LEVEL_CONTENT_MIN && level <= BLOCK_MAX_LEVEL) {
            if (!this.canHoldContent(parent)) {
                throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY);
            }
            return { level, kind: BlockKind.CONTENT };
        }

        throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY);
    }

    // ---------- update ----------

    private applyUpdate(state: CommitState, item: CommitItemReqDTO, target: Block): void {
        if (target.kind === BlockKind.EXPERIENCE) {
            // 1.1 활동명 변경: 사용자가 요청했을 때만, 20자 이내
            this.assertExplicitRequest(item);
            this.assertNameValid(item.content, BLOCK_NAME_MAX_LENGTH, 'ask_user');
        } else if (EXPERIENCE_SECTION_KINDS.includes(target.kind)) {
            throw this.protectedCategory();
        } else if (target.kind === BlockKind.CONTENT && target.level === CATEGORY_LEVEL) {
            // 1.3 사용자 카테고리 이름 변경
            this.assertNameValid(item.content, BLOCK_CONTENT_MAX_LENGTH, 'repair');
        } else if (target.kind === BlockKind.CONTENT) {
            this.assertContentValid(item.content);
        } else {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY);
        }

        // 같은 요청에서 여러 번 수정돼도 되돌릴 값은 커밋 이전 값이어야 한다.
        if (!(target.id in state.updatedBlocksPreviousContent)) {
            state.updatedBlocksPreviousContent[target.id] = target.content;
        }
        target.content = item.content ?? null;
        state.dirtyBlocks.add(target);
    }

    // ---------- delete ----------

    // 사용자 카테고리(3단계 CONTENT)와 내용 블록(4·5단계)을 하위 블록과 함께 지운다.
    // 활동·기본 카테고리는 지울 수 없다(되돌리기로 meta·세션 등을 복원할 수 없고, 기본 카테고리는 보호 대상).
    private applyDelete(state: CommitState, item: CommitItemReqDTO, target: Block): void {
        if (target.kind === BlockKind.EXPERIENCE) {
            throw this.activityChangeNotAllowed();
        }
        if (EXPERIENCE_SECTION_KINDS.includes(target.kind)) {
            throw this.protectedCategory();
        }
        if (target.kind !== BlockKind.CONTENT || !target.parentId) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET);
        }
        if (state.options.requireExplicitRequestForDelete) {
            this.assertExplicitRequest(item);
        }

        const subtree = [target, ...this.collectDescendants(target.id, state.blockById)];
        if (subtree.some((block) => EXPERIENCE_SECTION_KINDS.includes(block.kind))) {
            throw this.protectedCategory();
        }
        // 같은 요청에서 만든 블록이 하위에 있으면 되돌리기 스냅샷과 어긋난다.
        if (subtree.some((block) => state.createdBlockIds.has(block.id))) {
            throw this.createdInSameRequest('삭제');
        }
        this.assertNotEntangledWithMove(state, target, subtree);

        this.rememberOriginalOrder(state, target.parentId);
        state.deleted.siblingOrderByParentId[target.parentId] ??= this.sortedChildIds(
            target.parentId,
            state.blockById
        );

        for (const block of subtree) {
            state.deleted.blocks.push({
                id: block.id,
                parentId: block.parentId as string,
                level: block.level,
                kind: block.kind,
                position: block.position,
                content: block.content,
                placeholder: block.placeholder,
                createdAt: block.createdAt.toISOString(),
            });
            state.blockById.delete(block.id);
            // 앞선 수정·추가로 저장 대기 중이었어도 지울 블록은 저장하지 않는다. 뒤이은 이동의 중간 저장이
            // 옛 단계 그대로 저장하면, 이동한 부모의 새 단계와 맞지 않아 단계 트리거가 거절한다.
            state.dirtyBlocks.delete(block);
        }
    }

    // 되돌리기는 이동을 먼저 되돌린 뒤 삭제분을 넣는다. 그 순서로 복원할 수 없는 조합은 거절한다:
    // 이동한 블록을 다시 지우기, 이동한 블록 아래를 지우기, 이동한 블록의 원래 부모를 지우기.
    private assertNotEntangledWithMove(state: CommitState, target: Block, subtree: Block[]): void {
        if (state.moves.length === 0) {
            return;
        }
        const movedIds = new Set(state.moves.map((move) => move.id));
        const fromParentIds = new Set(state.moves.map((move) => move.fromParentId));
        const entangled =
            subtree.some((block) => movedIds.has(block.id) || fromParentIds.has(block.id)) ||
            this.collectAncestors(target, state.blockById).some((block) => movedIds.has(block.id));
        if (entangled) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                code: 'CONFLICTS_WITH_MOVE',
                requiredCondition:
                    '같은 요청에서 이동한 블록, 그 하위 블록, 이동 전 부모는 삭제할 수 없습니다. 요청을 나눠 보내 주세요.',
                recovery: 'repair',
            });
        }
    }

    // ---------- move ----------

    // 1.5 같은 활동 안에서 3~5단계 CONTENT를 하위 블록과 함께 옮긴다.
    private async applyMove(
        state: CommitState,
        item: CommitItemReqDTO,
        target: Block
    ): Promise<void> {
        if (target.kind === BlockKind.EXPERIENCE) {
            throw this.activityChangeNotAllowed();
        }
        if (EXPERIENCE_SECTION_KINDS.includes(target.kind)) {
            throw this.protectedCategory();
        }
        if (target.kind !== BlockKind.CONTENT || !target.parentId) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET);
        }
        this.assertExplicitRequest(item);
        if (state.createdBlockIds.has(target.id)) {
            throw this.createdInSameRequest('이동');
        }
        if (state.moves.some((move) => move.id === target.id)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                code: 'ALREADY_MOVED',
                requiredCondition: '한 요청에서 같은 블록은 한 번만 이동할 수 있습니다.',
                recovery: 'repair',
            });
        }

        const destination = this.resolveParent(state, item);
        this.assertInActivity(state, destination);
        if (destination.kind !== BlockKind.EXPERIENCE && !this.canHoldContent(destination)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, {
                code: 'INVALID_DESTINATION',
                requiredCondition: '도착 부모는 활동, 카테고리, 또는 4단계 내용 블록이어야 합니다.',
                recovery: 'ask_user',
            });
        }

        const descendants = this.collectDescendants(target.id, state.blockById);
        if (destination.id === target.id || descendants.some((d) => d.id === destination.id)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, {
                code: 'MOVE_INTO_SELF',
                requiredCondition: '블록을 자기 자신이나 하위 블록 아래로 옮길 수 없습니다.',
                recovery: 'ask_user',
            });
        }
        const newLevel = destination.level + 1;
        const levelDelta = newLevel - target.level;
        const deepestLevel = Math.max(target.level, ...descendants.map((d) => d.level));
        if (deepestLevel + levelDelta > BLOCK_MAX_LEVEL) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, {
                code: 'MAX_DEPTH_EXCEEDED',
                reason: `지정한 위치로 이동하면 하위 블록이 ${deepestLevel + levelDelta}단계가 됩니다.`,
                requiredCondition: `이동 후 하위 블록까지 최대 ${BLOCK_MAX_LEVEL}단계여야 합니다.`,
                recovery: 'ask_user',
            });
        }

        const fromParentId = target.parentId;
        const newSiblings = this.getSiblings(destination.id, state.blockById).filter(
            (block) => block.id !== target.id
        );
        const targetPosition = this.resolvePlacement(newSiblings, item);
        this.rememberOriginalOrder(state, fromParentId);
        this.rememberOriginalOrder(state, destination.id);
        state.moves.push({ id: target.id, fromParentId, fromLevel: target.level });

        const oldSiblings = this.getSiblings(fromParentId, state.blockById).filter(
            (block) => block.id !== target.id
        );
        this.blockService.reindexPositions(oldSiblings);

        target.parent = destination;
        target.parentId = destination.id;
        target.level = newLevel;
        for (const descendant of descendants) {
            descendant.level += levelDelta;
        }
        this.blockService.insertAtPosition(newSiblings, target, targetPosition);

        for (const block of [target, ...descendants, ...oldSiblings, ...newSiblings]) {
            state.dirtyBlocks.add(block);
        }
        // 뒤 작업이 이 위치를 부모로 새 블록을 넣을 수 있으므로 바뀐 단계를 바로 저장한다(단계 트리거).
        await this.flushDirtyBlocks(state, new Set());
    }

    // ---------- 공통 검사 ----------

    private resolveTarget(state: CommitState, item: CommitItemReqDTO): Block {
        if (!item.target_id) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET);
        }
        // blockById는 이미 userId로 스코프된 트리라 조회 성공 자체가 소유권 검증이다.
        const target = state.blockById.get(item.target_id);
        if (!target) {
            throw this.blockNotInMap();
        }
        this.assertInActivity(state, target);
        return target;
    }

    private resolveParent(state: CommitState, item: CommitItemReqDTO): Block {
        if (item.parent_item_id) {
            const parent = state.blockByItemId.get(item.parent_item_id);
            if (!parent) {
                throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET);
            }
            return parent;
        }
        if (item.parent_id) {
            const parent = state.blockById.get(item.parent_id);
            if (!parent) {
                throw this.blockNotInMap();
            }
            return parent;
        }
        throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY);
    }

    // 스펙 3번: 다른 사용자의 대상이면 stop. 다른 사용자의 블록과 없는(삭제된) 블록은 구분할 수 없으므로
    // 이 사용자의 맵에 없는 대상은 모두 stop으로 알린다.
    private blockNotInMap(): BusinessException {
        return commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
            code: 'INVALID_TARGET',
            requiredCondition: '대상·부모 블록은 이 사용자의 현재 맵에 있어야 합니다.',
            recovery: 'stop',
        });
    }

    // 모든 작업은 한 활동 안에서만 한다. 새 형식 요청이면 그 활동이 할당된 활동이어야 한다.
    private assertInActivity(state: CommitState, block: Block): void {
        const experienceId = this.resolveExperienceRootId(block, state.blockById);
        state.experienceId ??= experienceId;
        if (experienceId !== state.experienceId) {
            throw this.outOfActivity();
        }
    }

    private resolveExperienceRootId(block: Block, blockById: Map<string, Block>): string {
        let current = block;
        while (current.level > EXPERIENCE_LEVEL) {
            const parent = current.parentId ? blockById.get(current.parentId) : undefined;
            if (!parent) {
                throw new BusinessException(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET);
            }
            current = parent;
        }
        if (current.level !== EXPERIENCE_LEVEL || current.kind !== BlockKind.EXPERIENCE) {
            throw this.outOfActivity();
        }
        return current.id;
    }

    private assertExplicitRequest(item: CommitItemReqDTO): void {
        if (!item.explicit_request) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_EXPLICIT_REQUEST_REQUIRED, {
                code: 'EXPLICIT_REQUEST_REQUIRED',
                requiredCondition:
                    '활동명 변경·삭제·이동은 사용자의 요청 메시지(explicit_request)를 함께 보내야 합니다.',
                recovery: 'ask_user',
            });
        }
    }

    // 사용자 카테고리 이름은 스펙(1.2)의 category_name으로 받는다. 먼저 배포된 요청과 호환하려고 content도 받는다.
    private resolveAddContent(
        item: CommitItemReqDTO,
        isUserCategory: boolean
    ): string | null | undefined {
        const categoryName = item.category_name;
        if (categoryName == null) {
            return item.content;
        }
        const invalid = (reason: string) =>
            commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_HIERARCHY, {
                code: 'INVALID_CATEGORY_NAME',
                reason,
                requiredCondition:
                    'category_name은 사용자 카테고리(3단계) 생성에만 보내고, content와 함께 보낼 때는 같은 값이어야 합니다.',
                recovery: 'repair',
            });
        if (!isUserCategory) {
            throw invalid('category_name은 사용자 카테고리를 만들 때만 보낼 수 있습니다.');
        }
        if (item.content != null && item.content !== categoryName) {
            throw invalid('category_name과 content가 서로 다릅니다.');
        }
        return categoryName;
    }

    private assertNameValid(
        content: string | null | undefined,
        maxLength: number,
        recovery: 'repair' | 'ask_user'
    ): void {
        if (content == null || content.trim().length === 0 || content.length > maxLength) {
            throw commitFailure(ErrorCode.BLOCK_CONTENT_TOO_LONG, {
                code: 'NAME_LENGTH_INVALID',
                requiredCondition: `이름은 비어 있지 않고 ${maxLength}자 이내여야 합니다.`,
                recovery,
                extra: { maxLength },
            });
        }
    }

    private assertContentValid(content: string | null | undefined): void {
        if (content == null) {
            return;
        }
        if (content.trim().length === 0) {
            // HTTP 오류 코드는 기존과 같게 두고, AI가 길이를 줄이려 하지 않도록 details.code만 구분한다.
            throw commitFailure(ErrorCode.BLOCK_CONTENT_TOO_LONG, {
                code: 'CONTENT_EMPTY',
                reason: '내용이 비어 있습니다.',
                requiredCondition: '내용은 비어 있지 않고 500자 이내여야 합니다.',
                recovery: 'repair',
                extra: { maxLength: BLOCK_CONTENT_MAX_LENGTH },
            });
        }
        if (content.length > BLOCK_CONTENT_MAX_LENGTH) {
            throw new BusinessException(ErrorCode.BLOCK_CONTENT_TOO_LONG, {
                maxLength: BLOCK_CONTENT_MAX_LENGTH,
            });
        }
    }

    private canHoldContent(parent: Block): boolean {
        return (
            EXPERIENCE_SECTION_KINDS.includes(parent.kind) ||
            (parent.kind === BlockKind.CONTENT && parent.level < BLOCK_MAX_LEVEL)
        );
    }

    private protectedCategory(): BusinessException {
        return commitFailure(ErrorCode.EXPERIENCE_MAP_PROTECTED_CATEGORY, {
            code: 'PROTECTED_CATEGORY',
            requiredCondition:
                '기본 카테고리 5종은 이름 변경·삭제·이동할 수 없습니다. 하위 내용 블록은 삭제할 수 있습니다.',
            recovery: 'stop',
        });
    }

    private activityChangeNotAllowed(): BusinessException {
        return commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
            code: 'ACTIVITY_CHANGE_NOT_ALLOWED',
            requiredCondition:
                'AI는 활동을 만들거나 삭제·이동할 수 없습니다. 활동명 변경만 가능합니다.',
            recovery: 'stop',
        });
    }

    private outOfActivity(): BusinessException {
        return commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
            code: 'OUT_OF_ACTIVITY',
            requiredCondition:
                '모든 작업은 현재 채팅에 할당된 활동 안의 블록만 대상으로 해야 합니다.',
            recovery: 'stop',
        });
    }

    private createdInSameRequest(action: string): BusinessException {
        return commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
            code: 'CREATED_IN_SAME_REQUEST',
            requiredCondition: `같은 요청에서 만든 블록은 ${action}할 수 없습니다. 원하는 위치에 바로 추가해 주세요.`,
            recovery: 'repair',
        });
    }

    // ---------- 위치·트리 ----------

    // placement 생략: after_id가 있으면 그 뒤, 없으면 맨 끝 (예전 형식 요청과 같은 동작)
    // 기준이 없는 것은 null·생략뿐이다. 빈 문자열은 예전처럼 없는 기준 블록으로 보고 거절한다.
    private resolvePlacement(siblings: Block[], item: CommitItemReqDTO): number {
        const hasAfterId = item.after_id != null;
        const placement =
            item.placement ?? (hasAfterId ? CommitPlacement.AFTER : CommitPlacement.LAST);
        const invalid = (requiredCondition: string) =>
            commitFailure(ErrorCode.EXPERIENCE_MAP_INVALID_TARGET, {
                code: 'INVALID_PLACEMENT',
                requiredCondition,
                recovery: 'repair',
            });

        if (placement !== CommitPlacement.AFTER) {
            if (hasAfterId) {
                throw invalid('after_id는 placement=after일 때만 보낼 수 있습니다.');
            }
            return placement === CommitPlacement.FIRST ? 0 : siblings.length;
        }
        const sorted = [...siblings].sort((a, b) => a.position - b.position);
        const index = sorted.findIndex((sibling) => sibling.id === item.after_id);
        if (index === -1) {
            throw invalid('placement=after의 after_id는 도착 부모의 다른 자식이어야 합니다.');
        }
        return index + 1;
    }

    // 요청 전부터 있던 부모만 기록한다. 같은 요청에서 만든 부모는 되돌리기에서 통째로 지워진다.
    private rememberOriginalOrder(state: CommitState, parentId: string): void {
        if (state.createdBlockIds.has(parentId) || parentId in state.originalOrderByParentId) {
            return;
        }
        state.originalOrderByParentId[parentId] = this.sortedChildIds(parentId, state.blockById);
    }

    // 블록 단계 트리거가 부모의 현재 단계를 보므로, 부모가 자식보다 먼저 저장되도록 단계 순으로 저장한다.
    private async flushDirtyBlocks(state: CommitState, excludedIds: Set<string>): Promise<void> {
        const blocks = [...state.dirtyBlocks]
            .filter((block) => !excludedIds.has(block.id))
            .sort((a, b) => a.level - b.level);
        state.dirtyBlocks.clear();
        if (blocks.length > 0) {
            await this.blockRepository.saveAll(blocks);
        }
    }

    private sortedChildIds(parentId: string, blockById: Map<string, Block>): string[] {
        return this.getSiblings(parentId, blockById)
            .sort((a, b) => a.position - b.position)
            .map((block) => block.id);
    }

    // 부모별 자식 목록을 한 번만 만들어 하위 블록만 따라간다. 블록마다 전체 맵을 다시 훑으면 자식이 많을 때
    // 비용이 제곱으로 늘고, 그동안 맵 잠금을 잡고 있다.
    private collectDescendants(blockId: string, blockById: Map<string, Block>): Block[] {
        const childrenByParentId = new Map<string, Block[]>();
        for (const block of blockById.values()) {
            if (!block.parentId) continue;
            const children = childrenByParentId.get(block.parentId) ?? [];
            children.push(block);
            childrenByParentId.set(block.parentId, children);
        }
        const result: Block[] = [];
        const stack = [...(childrenByParentId.get(blockId) ?? [])];
        while (stack.length > 0) {
            const current = stack.pop() as Block;
            result.push(current);
            stack.push(...(childrenByParentId.get(current.id) ?? []));
        }
        return result;
    }

    private collectAncestors(block: Block, blockById: Map<string, Block>): Block[] {
        const ancestors: Block[] = [];
        let current = block.parentId ? blockById.get(block.parentId) : undefined;
        while (current) {
            ancestors.push(current);
            current = current.parentId ? blockById.get(current.parentId) : undefined;
        }
        return ancestors;
    }

    private getSiblings(parentId: string, blockById: Map<string, Block>): Block[] {
        return Array.from(blockById.values()).filter((block) => block.parentId === parentId);
    }

    private resolvePlaceholder(slotId: string | null | undefined): string | null {
        if (!slotId) {
            return null;
        }
        const placeholder = findSlotPlaceholder(slotId);
        if (placeholder === null) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_UNKNOWN_SLOT_ID);
        }
        return placeholder;
    }

    // 블록이 놓인 위치(활동부터 부모까지). 활동 자체는 활동명을 돌려준다.
    // 그룹부터 대상 블록 자신까지. 이름이 없는 단계(미분류 루트 등)는 건너뛴다.
    private buildPath(block: Block, blockById: Map<string, Block>): string {
        const segments: string[] = [];
        let current: Block | undefined = block;
        while (current) {
            const label = this.labelOf(current);
            if (label) {
                segments.unshift(label);
            }
            current = current.parentId ? blockById.get(current.parentId) : undefined;
        }
        return segments.join(' > ');
    }

    // 예전 형식 요청의 경로: 활동부터 부모까지(활동 자신이면 활동 이름).
    private buildLegacyPath(block: Block, blockById: Map<string, Block>): string {
        if (block.level === EXPERIENCE_LEVEL) {
            return this.labelOf(block);
        }
        const segments: string[] = [];
        let current = block.parentId ? blockById.get(block.parentId) : undefined;
        while (current && current.level >= EXPERIENCE_LEVEL) {
            segments.unshift(this.labelOf(current));
            current = current.parentId ? blockById.get(current.parentId) : undefined;
        }
        return segments.join(' > ');
    }

    private labelOf(block: Block): string {
        if (block.content) {
            return block.content;
        }
        const sectionKind = BLOCK_KIND_TO_SECTION_KIND.get(block.kind);
        if (sectionKind) {
            return SECTION_KIND_LABEL[sectionKind];
        }
        return block.placeholder ?? '';
    }
}

import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { IsolationLevel, Transactional } from 'typeorm-transactional';
import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { BlockService } from '../services/block.service';
import { ExperienceMapService } from '../services/experience-map.service';
import { ExperienceMetaService } from '../services/experience-meta.service';
import { AiActivityCommitLogService } from '../services/ai-activity-commit-log.service';
import { BlockCommitService } from '../services/block-commit.service';
import { AiCommitRequestRepository } from '../../infrastructure/repositories/ai-commit-request.repository';
import { AiExperienceSessionRepository } from '../../infrastructure/repositories/ai-experience-session.repository';
import { AiCommitRequest } from '../../domain/ai-commit-request.entity';
import { ExperienceMap } from '../../domain/experience-map.entity';
import { commitFailure } from '../utils/commit-failure';
import {
    BlockResDTO,
    CreateBlockReqDTO,
    ExperienceMapResDTO,
    MoveBlockReqDTO,
    UpdateBlockContentReqDTO,
} from '../dtos/block.dto';
import { CommitReqDTO, CommitResDTO, CommitStatusResDTO } from '../dtos/experience-map-commit.dto';
import { RevertResDTO } from '../dtos/experience-map-revert.dto';
import { BlockKind } from '../../domain/enums/block-kind.enum';

const INITIAL_GROUP_CONTENT = '새로운 그룹 1';
const INITIAL_EXPERIENCE_CONTENT = '새로운 활동 1';

@Injectable()
export class ExperienceMapFacade {
    constructor(
        private readonly blockService: BlockService,
        private readonly experienceMapService: ExperienceMapService,
        private readonly experienceMetaService: ExperienceMetaService,
        private readonly aiActivityCommitLogService: AiActivityCommitLogService,
        private readonly blockCommitService: BlockCommitService,
        private readonly aiCommitRequestRepository: AiCommitRequestRepository,
        private readonly aiExperienceSessionRepository: AiExperienceSessionRepository
    ) {}

    async getMap(userId: number): Promise<ExperienceMapResDTO> {
        await this.prepareMap(userId);
        return this.readMap(userId);
    }

    // 처음 조회하는 사용자의 초기 블록과 맵 행을 만든다. 쓰기는 읽기 스냅샷과 분리해 기본 격리 수준으로 커밋한다.
    @Transactional()
    private async prepareMap(userId: number): Promise<void> {
        await this.ensureInitialData(userId);
        await this.experienceMapService.getOrCreate(userId);
    }

    // 트리·활동 버전·mapVersion·되돌리기 가능 요청을 같은 시점으로 읽는다. READ COMMITTED에서는 쿼리마다
    // 커밋된 최신 상태를 보므로, 조회 사이에 다른 쓰기가 커밋되면 이전 트리와 새 활동 버전이 섞일 수 있다.
    @Transactional({ isolationLevel: IsolationLevel.REPEATABLE_READ })
    private async readMap(userId: number): Promise<ExperienceMapResDTO> {
        const experienceMap = await this.experienceMapService.getOrCreate(userId);
        const blocks = await this.blockService.getTreeByUserId(userId);
        const experienceBlockIds = blocks
            .filter((block) => block.kind === BlockKind.EXPERIENCE)
            .map((block) => block.id);
        const experienceMetas =
            await this.experienceMetaService.findAllByBlockIds(experienceBlockIds);
        const revertibleLogs = await this.aiActivityCommitLogService.findRevertibleByActivityId(
            userId,
            experienceMetas
        );
        const revertibleRequestIdByActivityId = new Map(
            [...revertibleLogs].map(([activityId, log]) => [activityId, log.requestId])
        );
        const latest = [...revertibleLogs.values()].sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
        )[0];
        return ExperienceMapResDTO.from(
            experienceMap,
            blocks,
            experienceMetas,
            revertibleRequestIdByActivityId,
            latest?.requestId ?? null
        );
    }

    @Transactional()
    async createBlock(userId: number, body: CreateBlockReqDTO): Promise<BlockResDTO> {
        await this.blockService.getOrCreateRootBlock(userId);
        const experienceMap = await this.experienceMapService.getOrCreateForUpdate(userId);
        this.experienceMapService.assertVersion(experienceMap, body.expectedMapVersion);
        const block = await this.blockService.createBlock(
            userId,
            body.kind,
            body.parentId ?? null,
            body.content ?? null
        );
        // 새 활동은 버전 1로 시작하고, 활동 아래에 만든 블록은 그 활동의 버전을 올린다.
        const activityIds = await this.blockService.resolveActivityIds(userId, [body.parentId]);
        await this.experienceMetaService.bumpActivityVersions(activityIds);
        await this.experienceMapService.bumpVersion(experienceMap);
        await this.aiActivityCommitLogService.discardByActivityIds(activityIds);
        return BlockResDTO.fromEntity(block);
    }

    @Transactional()
    async updateBlockContent(
        userId: number,
        blockId: string,
        body: UpdateBlockContentReqDTO
    ): Promise<BlockResDTO> {
        const experienceMap = await this.experienceMapService.getOrCreateForUpdate(userId);
        this.experienceMapService.assertVersion(experienceMap, body.expectedMapVersion);
        const block = await this.blockService.updateContent(blockId, userId, body.content ?? null);
        // 활동명 변경도 활동 버전을 올린다. 그룹명 변경은 해당 활동이 없다.
        const activityIds = await this.blockService.resolveActivityIds(userId, [blockId]);
        await this.experienceMetaService.bumpActivityVersions(activityIds);
        await this.experienceMapService.bumpVersion(experienceMap);
        await this.aiActivityCommitLogService.discardByActivityIds(activityIds);
        return BlockResDTO.fromEntity(block);
    }

    @Transactional()
    async deleteBlock(userId: number, blockId: string, expectedMapVersion: string): Promise<void> {
        const experienceMap = await this.experienceMapService.getOrCreateForUpdate(userId);
        this.experienceMapService.assertVersion(experienceMap, expectedMapVersion);
        // 삭제 전에 찾는다. 활동 자체를 지우면 meta도 CASCADE로 사라져 버전 갱신은 매칭되지 않는다.
        const activityIds = await this.blockService.resolveActivityIds(userId, [blockId]);
        await this.blockService.deleteBlock(blockId, userId);
        await this.experienceMetaService.bumpActivityVersions(activityIds);
        await this.experienceMapService.bumpVersion(experienceMap);
        await this.aiActivityCommitLogService.discardByActivityIds(activityIds);
    }

    @Transactional()
    async moveBlock(userId: number, blockId: string, body: MoveBlockReqDTO): Promise<BlockResDTO> {
        const experienceMap = await this.experienceMapService.getOrCreateForUpdate(userId);
        this.experienceMapService.assertVersion(experienceMap, body.expectedMapVersion);
        const activityIds = await this.blockService.resolveActivityIdsForMove(
            blockId,
            userId,
            body.parentId
        );
        const block = await this.blockService.moveBlock(
            blockId,
            userId,
            body.parentId,
            body.position
        );
        await this.experienceMetaService.bumpActivityVersions(activityIds);
        await this.experienceMapService.bumpVersion(experienceMap);
        await this.aiActivityCommitLogService.discardByActivityIds(activityIds);
        return BlockResDTO.fromEntity(block);
    }

    @Transactional()
    async commit(dto: CommitReqDTO): Promise<CommitResDTO> {
        const userId = Number(dto.user_id);
        const itemsHash = this.hashItems(dto.items);
        // 활동 버전을 보내는 새 형식(FO-234). 메인 서버를 먼저 배포하므로 예전 형식도 받는다.
        const activityId = dto.base_activity_version !== undefined ? dto.activity_id! : null;

        const existingRequest = await this.aiCommitRequestRepository.findByUserIdAndRequestId(
            userId,
            dto.request_id
        );
        if (existingRequest) {
            const otherActivity =
                activityId !== null &&
                existingRequest.blockId !== null &&
                existingRequest.blockId !== activityId;
            if (existingRequest.itemsHash !== itemsHash || otherActivity) {
                throw new BusinessException(ErrorCode.EXPERIENCE_MAP_REQUEST_ID_REUSED);
            }
            return existingRequest.result as unknown as CommitResDTO;
        }

        // 같은 사용자의 모든 쓰기는 이 행을 먼저 잠가 직렬화된다. 아래 활동 버전 비교도 이 잠금 안에서 한다.
        const experienceMap = await this.experienceMapService.findForUpdateOrThrow(userId);
        if (activityId === null) {
            this.assertLegacyMapVersion(experienceMap, dto.base_map_version);
        } else {
            await this.assertActivityVersion(experienceMap, activityId, dto.base_activity_version!);
            await this.assertRequestBelongsToActivity(dto, userId, activityId);
        }

        const allBlocks = await this.blockService.getTreeByUserId(userId);
        const commitResult = await this.blockCommitService.execute(userId, dto.items, allBlocks, {
            activityId,
            requireExplicitRequestForDelete: activityId !== null,
        });
        const { experienceId } = commitResult;

        const [meta] = await this.experienceMetaService.findAllByBlockIds([experienceId]);
        if (!meta) {
            throw this.activityNotFound(experienceId);
        }
        const previousActivityVersion = meta.activityVersion;
        const committedActivityVersion = String(BigInt(previousActivityVersion) + 1n);
        await this.experienceMetaService.bumpActivityVersions([experienceId]);
        const previousVersion = experienceMap.mapVersion;
        const updatedMap = await this.experienceMapService.bumpVersion(experienceMap);

        const result = new CommitResDTO();
        result.request_id = dto.request_id;
        result.activity_id = experienceId;
        result.previous_version = Number(previousVersion);
        result.map_version = Number(updatedMap.mapVersion);
        result.previous_activity_version = Number(previousActivityVersion);
        result.activity_version = Number(committedActivityVersion);
        result.applied = commitResult.applied;

        await this.aiActivityCommitLogService.record(userId, {
            activityId: experienceId,
            requestId: dto.request_id,
            previousVersion,
            committedVersion: updatedMap.mapVersion,
            previousActivityVersion,
            committedActivityVersion,
            createdBlockIds: commitResult.createdBlockIds,
            updatedBlocks: commitResult.updatedBlocksPreviousContent,
            deletedBlocks: commitResult.deletedBlocks,
            movedBlocks: commitResult.movedBlocks,
        });

        const ledgerEntry = new AiCommitRequest();
        ledgerEntry.userId = userId;
        ledgerEntry.requestId = dto.request_id;
        ledgerEntry.blockId = experienceId;
        ledgerEntry.itemsHash = itemsHash;
        ledgerEntry.result = result as unknown as Record<string, unknown>;
        await this.aiCommitRequestRepository.save(ledgerEntry);

        return result;
    }

    // 예전 형식 요청: 활동 버전이 없으므로 기존처럼 전체 맵 버전으로 검사한다.
    private assertLegacyMapVersion(experienceMap: ExperienceMap, baseMapVersion: number): void {
        if (experienceMap.mapVersion !== String(baseMapVersion)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_VERSION_CONFLICT, {
                code: 'MAP_VERSION_CONFLICT',
                requiredCondition: '최신 맵과 두 버전을 다시 조회해 변경안을 다시 검증해야 합니다.',
                recovery: 'refresh',
                extra: { currentMapVersion: experienceMap.mapVersion },
            });
        }
    }

    // 새 형식 요청: 할당된 활동의 버전만 비교한다. 다른 활동의 변경으로 맵 버전만 달라졌으면 저장한다.
    private async assertActivityVersion(
        experienceMap: ExperienceMap,
        activityId: string,
        baseActivityVersion: number
    ): Promise<void> {
        const activity = await this.blockService.findExperience(activityId, experienceMap.userId);
        const [meta] = activity
            ? await this.experienceMetaService.findAllByBlockIds([activityId])
            : [];
        if (!meta) {
            throw this.activityNotFound(activityId);
        }
        if (meta.activityVersion !== String(baseActivityVersion)) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT, {
                code: 'ACTIVITY_VERSION_CONFLICT',
                requiredCondition:
                    '최신 활동 내용과 두 버전을 다시 조회해 변경안을 다시 검증해야 합니다.',
                recovery: 'refresh',
                extra: {
                    activity_id: activityId,
                    currentActivityVersion: Number(meta.activityVersion),
                    currentMapVersion: Number(experienceMap.mapVersion),
                },
            });
        }
    }

    // explicit_request를 보냈으면, 이 AI 요청이 할당된 활동의 채팅에서 나왔는지 확인한다.
    // 메시지 실존·원문 일치는 AI 서버가 검사한다.
    private async assertRequestBelongsToActivity(
        dto: CommitReqDTO,
        userId: number,
        activityId: string
    ): Promise<void> {
        if (!dto.items.some((item) => item.explicit_request)) {
            return;
        }
        const requestActivityId = await this.aiExperienceSessionRepository.findRequestActivityId(
            userId,
            dto.request_id
        );
        if (requestActivityId !== activityId) {
            throw commitFailure(ErrorCode.EXPERIENCE_MAP_EXPLICIT_REQUEST_REQUIRED, {
                code: 'EXPLICIT_REQUEST_UNVERIFIED',
                requiredCondition:
                    'explicit_request는 할당된 활동의 채팅 요청에서 나온 것이어야 합니다.',
                recovery: 'ask_user',
                extra: { activity_id: activityId },
            });
        }
    }

    private activityNotFound(activityId: string): BusinessException {
        return commitFailure(ErrorCode.EXPERIENCE_MAP_ACTIVITY_NOT_FOUND, {
            code: 'ACTIVITY_NOT_FOUND',
            requiredCondition:
                '할당된 활동이 있어야 합니다. 활동이 삭제되었으면 이 요청을 끝내야 합니다.',
            recovery: 'stop',
            extra: { activity_id: activityId },
        });
    }

    @Transactional()
    async revert(userId: number, requestId: string, activityId?: string): Promise<RevertResDTO> {
        const experienceMap = await this.experienceMapService.findForUpdateOrThrow(userId);
        const log = await this.aiActivityCommitLogService.findRevertibleOrThrow(
            userId,
            requestId,
            activityId
        );

        // 이 활동이 AI 반영 직후 그대로일 때만 되돌린다. 다른 활동의 변경(맵 버전)은 보지 않는다.
        const [meta] = await this.experienceMetaService.findAllByBlockIds([log.blockId]);
        if (!meta || meta.activityVersion !== log.committedActivityVersion) {
            throw new BusinessException(ErrorCode.EXPERIENCE_MAP_ACTIVITY_VERSION_CONFLICT, {
                activity_id: log.blockId,
                currentActivityVersion: meta ? Number(meta.activityVersion) : null,
            });
        }

        // 순서: 이동 되돌리기 → 생성분 삭제 → 삭제분 복원 → 내용 복원 → 형제 순서.
        // 이동을 먼저 돌려야 새로 만든 블록 아래로 옮긴 블록이 생성분과 함께 지워지지 않는다.
        if (log.movedBlocks) {
            await this.blockService.restoreMoves(userId, log.movedBlocks, log.createdBlockIds);
        }
        await this.blockService.deleteByIds(log.createdBlockIds);
        if (log.deletedBlocks) {
            await this.blockService.restoreDeleted(userId, log.deletedBlocks);
        }
        if (log.updatedBlocks) {
            await this.blockService.restoreContent(userId, log.updatedBlocks);
        }
        if (log.movedBlocks) {
            await this.blockService.restoreSiblingOrder(log.movedBlocks.siblingOrderByParentId);
        }

        await this.experienceMetaService.bumpActivityVersions([log.blockId]);
        const updatedMap = await this.experienceMapService.bumpVersion(experienceMap);
        await this.aiActivityCommitLogService.discardByActivityIds([log.blockId]);

        return RevertResDTO.of(
            log.blockId,
            String(BigInt(meta.activityVersion) + 1n),
            updatedMap.mapVersion,
            requestId
        );
    }

    async getCommitStatus(requestId: string): Promise<CommitStatusResDTO> {
        const entry = await this.aiCommitRequestRepository.findByRequestId(requestId);
        const status = new CommitStatusResDTO();
        status.committed = entry !== null;
        status.result = entry ? (entry.result as unknown as CommitResDTO) : null;
        return status;
    }

    // 신규 사용자: 미분류 루트 + 그룹 1 + 활동 1(하위 SECTION 5·기본 CONTENT 슬롯 18개 자동 생성)
    // = 총 26블록. 경험 맵 행이 없고 루트 외 블록도 없을 때만 만든다
    // (기존 경험 정리를 이관받아 블록은 있지만 맵 행이 없는 사용자에게 중복 생성하지 않도록).
    private async ensureInitialData(userId: number): Promise<void> {
        const root = await this.blockService.getOrCreateRootBlock(userId);
        if (await this.experienceMapService.tryFind(userId)) {
            return;
        }
        const blocks = await this.blockService.getTreeByUserId(userId);
        if (blocks.some((block) => block.id !== root.id)) {
            return;
        }

        const group = await this.blockService.createBlock(
            userId,
            BlockKind.GROUP,
            null,
            INITIAL_GROUP_CONTENT
        );
        await this.blockService.createBlock(
            userId,
            BlockKind.EXPERIENCE,
            group.id,
            INITIAL_EXPERIENCE_CONTENT
        );
    }

    // request_id 재사용 판정 근거. items 배열을 그대로 직렬화해 해시한다
    // (검증을 통과한 DTO라 필드 순서가 항상 동일하다).
    private hashItems(items: CommitReqDTO['items']): string {
        return createHash('sha256').update(JSON.stringify(items)).digest('hex');
    }
}

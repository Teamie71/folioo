import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Min, MaxLength, ValidateIf } from 'class-validator';
import { Block, BLOCK_CONTENT_MAX_LENGTH } from '../../domain/block.entity';
import { BlockKind } from '../../domain/enums/block-kind.enum';
import { ExperienceMeta } from '../../domain/experience-meta.entity';
import { ExperienceMap } from '../../domain/experience-map.entity';
import { IsBigintId } from 'src/common/decorators/is-bigint-id.decorator';
import { SourceType } from 'src/modules/portfolio/domain/enums/source-type.enum';
import { PortfolioStatus } from 'src/modules/portfolio/domain/enums/portfolio-status.enum';

const EXPECTED_ACTIVITY_ID_DESCRIPTION =
    '편집 대상이 속한 활동(EXPERIENCE) ID. expectedActivityVersion과 함께 보낸다.';

const EXPECTED_ACTIVITY_VERSION_DESCRIPTION =
    '요청 전 GET /experience-map으로 읽은 대상 활동의 experienceMeta.activityVersion. expectedActivityId와 함께 보낸다. ' +
    '편집이 그 활동 하나만 바꾸면 이 값만 비교하고, 다른 활동의 변경으로 mapVersion만 달라졌으면 저장한다. ' +
    '활동 버전이 다르면 409(EXPERIENCE_MAP4093). 생략했거나 대상이 그 사이 다른 활동으로 옮겨졌으면, ' +
    '활동 밖 편집(그룹 생성, 이름 변경, 활동의 그룹 이동)과 두 활동에 걸친 이동과 같이 expectedMapVersion으로 비교한다.';

export class CreateBlockReqDTO {
    @IsEnum(BlockKind)
    @ApiProperty({ enum: BlockKind, example: BlockKind.GROUP })
    kind: BlockKind;

    @IsOptional()
    @IsBigintId()
    @ApiProperty({
        type: 'string',
        required: false,
        nullable: true,
        example: '12',
        description: '부모 블록 id (bigint라 문자열로 주고받는다). 루트 GROUP 생성 시 생략',
    })
    parentId?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(BLOCK_CONTENT_MAX_LENGTH)
    @ApiProperty({ required: false, nullable: true, maxLength: BLOCK_CONTENT_MAX_LENGTH })
    content?: string | null;

    @IsString()
    @ApiProperty({
        type: 'string',
        example: '1',
        description:
            '요청 전 GET /experience-map으로 읽은 mapVersion. 그 사이 다른 요청이 먼저 반영돼 현재 값과 다르면 409로 거부된다.',
    })
    expectedMapVersion: string;

    @ValidateIf((dto: CreateBlockReqDTO) => dto.expectedActivityVersion !== undefined)
    @IsBigintId()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '200',
        description: EXPECTED_ACTIVITY_ID_DESCRIPTION,
    })
    expectedActivityId?: string;

    @ValidateIf((dto: CreateBlockReqDTO) => dto.expectedActivityId !== undefined)
    @IsString()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '3',
        description: EXPECTED_ACTIVITY_VERSION_DESCRIPTION,
    })
    expectedActivityVersion?: string;
}

export class UpdateBlockContentReqDTO {
    @IsOptional()
    @IsString()
    @MaxLength(BLOCK_CONTENT_MAX_LENGTH)
    @ApiProperty({ required: false, nullable: true, maxLength: BLOCK_CONTENT_MAX_LENGTH })
    content?: string | null;

    @IsString()
    @ApiProperty({
        type: 'string',
        example: '1',
        description:
            '요청 전 GET /experience-map으로 읽은 mapVersion. 그 사이 다른 요청이 먼저 반영돼 현재 값과 다르면 409로 거부된다.',
    })
    expectedMapVersion: string;

    @ValidateIf((dto: UpdateBlockContentReqDTO) => dto.expectedActivityVersion !== undefined)
    @IsBigintId()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '200',
        description: EXPECTED_ACTIVITY_ID_DESCRIPTION,
    })
    expectedActivityId?: string;

    @ValidateIf((dto: UpdateBlockContentReqDTO) => dto.expectedActivityId !== undefined)
    @IsString()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '3',
        description: EXPECTED_ACTIVITY_VERSION_DESCRIPTION,
    })
    expectedActivityVersion?: string;
}

export class DeleteBlockQueryDTO {
    @IsString()
    @ApiProperty({
        type: 'string',
        example: '1',
        description:
            '요청 전 GET /experience-map으로 읽은 mapVersion. 그 사이 다른 요청이 먼저 반영돼 현재 값과 다르면 409로 거부된다.',
    })
    expectedMapVersion: string;

    @ValidateIf((dto: DeleteBlockQueryDTO) => dto.expectedActivityVersion !== undefined)
    @IsBigintId()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '200',
        description: EXPECTED_ACTIVITY_ID_DESCRIPTION,
    })
    expectedActivityId?: string;

    @ValidateIf((dto: DeleteBlockQueryDTO) => dto.expectedActivityId !== undefined)
    @IsString()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '3',
        description: EXPECTED_ACTIVITY_VERSION_DESCRIPTION,
    })
    expectedActivityVersion?: string;
}

export class MoveBlockReqDTO {
    @IsOptional()
    @IsBigintId()
    @ApiProperty({
        type: 'string',
        required: false,
        nullable: true,
        example: '12',
        description:
            '새 부모 블록 id (bigint라 문자열로 주고받는다). 생략하면 같은 부모 내에서 순서만 변경한다. ' +
            '1단계(그룹) 블록은 위계(부모)를 변경할 수 없다. 2단계(활동) 블록은 다른 그룹으로 이동할 수 있다.',
    })
    parentId?: string | null;

    @IsInt()
    @Min(0)
    @ApiProperty({ example: 0, minimum: 0, description: '새 부모(또는 기존 부모) 내에서의 순서' })
    position: number;

    @IsString()
    @ApiProperty({
        type: 'string',
        example: '1',
        description:
            '요청 전 GET /experience-map으로 읽은 mapVersion. 그 사이 다른 요청이 먼저 반영돼 현재 값과 다르면 409로 거부된다.',
    })
    expectedMapVersion: string;

    @ValidateIf((dto: MoveBlockReqDTO) => dto.expectedActivityVersion !== undefined)
    @IsBigintId()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '200',
        description: EXPECTED_ACTIVITY_ID_DESCRIPTION,
    })
    expectedActivityId?: string;

    @ValidateIf((dto: MoveBlockReqDTO) => dto.expectedActivityId !== undefined)
    @IsString()
    @ApiProperty({
        type: 'string',
        required: false,
        example: '3',
        description: EXPECTED_ACTIVITY_VERSION_DESCRIPTION,
    })
    expectedActivityVersion?: string;
}

export class ExperienceMetaResDTO {
    @ApiProperty({
        type: 'string',
        example: '1',
        description:
            '활동 버전 (bigint라 문자열). 활동명·내용·블록 구조·순서가 바뀔 때마다 1 오른다. ' +
            '그룹 편집과 활동의 그룹 이동은 올리지 않는다.',
    })
    activityVersion: string;

    @ApiProperty({ type: Number, required: false, nullable: true })
    contributionRate: number | null;

    @ApiProperty({ enum: SourceType })
    sourceType: SourceType;

    @ApiProperty({ enum: PortfolioStatus })
    status: PortfolioStatus;

    @ApiProperty({ type: Number, required: false, nullable: true })
    experienceId: number | null;

    @ApiProperty({
        type: String,
        nullable: true,
        example: '550e8400-e29b-41d4-a716-446655440000',
        description:
            '이 활동에서 지금 되돌릴 수 있는 AI 작업의 request_id. 활동의 최신 AI 작업이 아니거나, ' +
            '24시간이 지났거나, 이후 이 활동이 바뀌었으면 null. 다른 활동의 변경과는 무관하다.',
    })
    revertibleRequestId: string | null;

    static from(
        experienceMeta: ExperienceMeta,
        revertibleRequestId: string | null = null
    ): ExperienceMetaResDTO {
        const dto = new ExperienceMetaResDTO();
        dto.revertibleRequestId = revertibleRequestId;
        dto.activityVersion = experienceMeta.activityVersion;
        dto.contributionRate = experienceMeta.contributionRate;
        dto.sourceType = experienceMeta.sourceType;
        dto.status = experienceMeta.status;
        dto.experienceId = experienceMeta.experienceId;
        return dto;
    }
}

export class BlockResDTO {
    @ApiProperty({
        type: 'string',
        example: '12',
        description: 'bigint라 JS number 정밀도(2^53) 초과를 피하기 위해 문자열로 반환한다.',
    })
    id: string;

    @ApiProperty({
        type: 'string',
        nullable: true,
        example: '12',
        description: 'bigint라 문자열로 반환한다. 1단계(루트) 블록은 null.',
    })
    parentId: string | null;

    level: number;
    @ApiProperty({ enum: BlockKind })
    kind: BlockKind;
    position: number;
    content: string | null;
    placeholder: string | null;
    createdAt: string;
    updatedAt: string;
    @ApiProperty({ type: () => ExperienceMetaResDTO, required: false })
    experienceMeta?: ExperienceMetaResDTO;
    @ApiProperty({ type: () => [BlockResDTO] })
    children: BlockResDTO[];

    static fromEntity(
        block: Block,
        experienceMeta?: ExperienceMeta,
        revertibleRequestId: string | null = null
    ): BlockResDTO {
        const dto = new BlockResDTO();
        dto.id = block.id;
        dto.parentId = block.parentId;
        dto.level = block.level;
        dto.kind = block.kind;
        dto.position = block.position;
        dto.content = block.content;
        dto.placeholder = block.placeholder;
        dto.createdAt = block.createdAt.toISOString();
        dto.updatedAt = block.updatedAt.toISOString();
        dto.experienceMeta = experienceMeta
            ? ExperienceMetaResDTO.from(experienceMeta, revertibleRequestId)
            : undefined;
        dto.children = [];
        return dto;
    }
}

export class ExperienceMapResDTO {
    @ApiProperty({
        type: 'string',
        example: '1',
        description: '낙관적 잠금 버전 (bigint라 문자열로 반환)',
    })
    mapVersion: string;
    @ApiProperty({ type: () => [BlockResDTO] })
    roots: BlockResDTO[];
    @ApiProperty({
        type: String,
        nullable: true,
        example: '550e8400-e29b-41d4-a716-446655440000',
        description:
            '[호환용] 활동별 되돌리기 가능 요청 중 가장 최근 것. 활동별 값은 experienceMeta.revertibleRequestId를 쓴다.',
    })
    revertibleRequestId: string | null;

    static from(
        experienceMap: ExperienceMap,
        blocks: Block[],
        experienceMetas: ExperienceMeta[],
        revertibleRequestIdByActivityId: Map<string, string>,
        latestRevertibleRequestId: string | null
    ): ExperienceMapResDTO {
        const experienceMetaByBlockId = new Map(
            experienceMetas.map((meta) => [meta.blockId, meta])
        );

        const nodeById = new Map<string, BlockResDTO>();
        const childrenByParentId = new Map<string | null, BlockResDTO[]>();

        for (const block of blocks) {
            const node = BlockResDTO.fromEntity(
                block,
                experienceMetaByBlockId.get(block.id),
                revertibleRequestIdByActivityId.get(block.id) ?? null
            );
            nodeById.set(block.id, node);
            const siblings = childrenByParentId.get(block.parentId) ?? [];
            siblings.push(node);
            childrenByParentId.set(block.parentId, siblings);
        }

        for (const node of nodeById.values()) {
            node.children = childrenByParentId.get(node.id) ?? [];
        }

        const dto = new ExperienceMapResDTO();
        dto.mapVersion = experienceMap.mapVersion;
        dto.roots = childrenByParentId.get(null) ?? [];
        dto.revertibleRequestId = latestRevertibleRequestId;
        return dto;
    }
}

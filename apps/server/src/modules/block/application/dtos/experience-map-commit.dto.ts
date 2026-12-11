import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMinSize,
    IsArray,
    IsEnum,
    IsInt,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    IsUUID,
    Min,
    ValidateIf,
    ValidateNested,
} from 'class-validator';
import { IsBigintId } from 'src/common/decorators/is-bigint-id.decorator';
import { SectionKind } from '../../domain/enums/section-kind.enum';

export enum CommitItemAction {
    ADD = 'add',
    UPDATE = 'update',
    DELETE = 'delete',
    MOVE = 'move',
}

export enum CommitPlacement {
    FIRST = 'first',
    LAST = 'last',
    AFTER = 'after',
}

// 활동명 변경·삭제·이동의 근거가 된 사용자 메시지.
// 백엔드는 형식과 요청·활동 연결만 검사하고, 메시지 실존·원문 일치는 AI 서버가 검사한다.
export class ExplicitRequestReqDTO {
    @IsBigintId()
    @ApiProperty({ example: '1024', description: 'ai_experience_message.id (십진 정수 문자열)' })
    message_id: string;

    @IsString()
    @IsNotEmpty()
    @ApiProperty({ example: '지금 활동 이름을 결제 시스템 개선으로 바꿔줘' })
    quote: string;
}

export class CommitItemReqDTO {
    @IsString()
    @ApiProperty({ example: 'it_1' })
    item_id: string;

    @IsEnum(CommitItemAction)
    @ApiProperty({ enum: CommitItemAction })
    action: CommitItemAction;

    @IsOptional()
    @IsString()
    @ApiProperty({
        required: false,
        nullable: true,
        example: '3021',
        description: 'add: 새 블록의 부모. move: 도착 부모(같은 활동 안).',
    })
    parent_id?: string | null;

    @IsOptional()
    @IsString()
    @ApiProperty({
        required: false,
        nullable: true,
        description:
            '같은 요청에서 앞서 정의한 add item을 부모로 쓸 때. 부모가 자식보다 먼저 나와야 한다.',
    })
    parent_item_id?: string | null;

    @IsOptional()
    @IsEnum(SectionKind)
    @ApiProperty({ required: false, nullable: true, enum: SectionKind })
    section_kind?: SectionKind | null;

    @IsOptional()
    @IsString()
    @ApiProperty({ required: false, nullable: true, example: 'PROBLEM_SOLVING.SUMMARY' })
    slot_id?: string | null;

    @IsOptional()
    @IsString()
    @ApiProperty({
        required: false,
        nullable: true,
        maxLength: 500,
        description:
            '블록 내용 또는 이름. 활동명은 20자, 사용자 카테고리·내용 블록은 500자 이내. ' +
            '3단계에 section_kind 없이 add하면 category_name이 없을 때 이 값을 이름으로 사용자 카테고리를 만든다.',
    })
    content?: string | null;

    @IsOptional()
    @IsString()
    @ApiProperty({
        required: false,
        nullable: true,
        maxLength: 500,
        description:
            '사용자 카테고리 이름(스펙 1.2). 3단계에 section_kind 없이 add할 때만 보낸다. ' +
            '없으면 content를 이름으로 쓰고, 둘 다 보내면 같은 값이어야 한다.',
    })
    category_name?: string | null;

    @IsOptional()
    @IsEnum(CommitPlacement)
    @ApiProperty({
        required: false,
        enum: CommitPlacement,
        description: 'add·move 위치. 생략하면 after_id가 있을 때 after, 없으면 last(맨 끝).',
    })
    placement?: CommitPlacement;

    @IsOptional()
    @IsString()
    @ApiProperty({
        required: false,
        nullable: true,
        description: 'placement=after일 때 기준 형제. 같은 도착 부모의 자식이어야 한다.',
    })
    after_id?: string | null;

    @IsOptional()
    // ValidateNested는 배열이면 원소만 검사하므로, 단일 객체인지 먼저 확인한다(빈 배열이 근거로 통과하지 않게).
    @IsObject()
    @ValidateNested()
    @Type(() => ExplicitRequestReqDTO)
    @ApiProperty({
        required: false,
        type: () => ExplicitRequestReqDTO,
        description:
            '활동명 변경·이동에는 필수. 삭제는 base_activity_version을 보내는 새 형식 요청에서 필수.',
    })
    explicit_request?: ExplicitRequestReqDTO;

    @IsOptional()
    @IsString()
    @ApiProperty({
        required: false,
        description:
            'update·delete·move 시 필수. delete·move는 3~5단계 CONTENT만 가능하고 하위 블록도 함께 처리된다. ' +
            '기본 카테고리(SECTION_*)는 이름 변경·삭제·이동할 수 없다.',
    })
    target_id?: string;
}

export class CommitReqDTO {
    @IsString()
    @ApiProperty({ example: '123' })
    user_id: string;

    @IsUUID()
    @ApiProperty()
    request_id: string;

    @IsInt()
    @ApiProperty({
        example: 42,
        description:
            '읽은 전체 맵 버전. base_activity_version이 없는 예전 형식 요청에서만 검사한다.',
    })
    base_map_version: number;

    @ValidateIf((dto: CommitReqDTO) => dto.base_activity_version !== undefined)
    @IsBigintId()
    @ApiProperty({
        required: false,
        example: '200',
        description: '할당된 활동 ID. base_activity_version과 함께 보낸다.',
    })
    activity_id?: string;

    @ValidateIf((dto: CommitReqDTO) => dto.activity_id !== undefined)
    @IsInt()
    @Min(1)
    @ApiProperty({
        required: false,
        example: 7,
        description:
            '읽은 활동 버전. 보내면 이 값만 현재 활동 버전과 비교하고(다르면 409 EXPERIENCE_MAP4093), ' +
            '전체 맵 버전 차이로는 거절하지 않는다.',
    })
    base_activity_version?: number;

    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => CommitItemReqDTO)
    @ApiProperty({ type: () => [CommitItemReqDTO] })
    items: CommitItemReqDTO[];
}

export class CommitAppliedItemResDTO {
    @ApiProperty({ example: 'it_1' })
    item_id: string;

    @ApiProperty({ enum: CommitItemAction })
    action: CommitItemAction;

    @ApiProperty({ example: '3701' })
    block_id: string;

    @ApiProperty({
        example: '프로젝트 > 커머스 리뉴얼 > 협업 경험',
        description:
            '새 형식 요청(activity_id·base_activity_version 포함): 그룹부터 대상 블록 자신까지의 경로. ' +
            '추가·수정·이동은 변경 후, 삭제는 삭제 전 경로이고 이름 없는 단계(미분류 루트)는 뺀다. ' +
            '예전 형식 요청: 활동부터 부모까지(예: 커머스 리뉴얼 > 문제해결).',
    })
    path: string;

    static of(
        itemId: string,
        action: CommitItemAction,
        blockId: string,
        path: string
    ): CommitAppliedItemResDTO {
        const dto = new CommitAppliedItemResDTO();
        dto.item_id = itemId;
        dto.action = action;
        dto.block_id = blockId;
        dto.path = path;
        return dto;
    }
}

export class CommitResDTO {
    @ApiProperty()
    request_id: string;

    @ApiProperty({ example: 42 })
    previous_version: number;

    @ApiProperty({ example: 43 })
    map_version: number;

    // 아래 세 필드는 새 응답에 항상 있다. 다만 FO-234 배포 전에 저장된 응답(같은 request_id 재요청·결과 조회)에는
    // 없다. 당시 활동 버전은 기록된 적이 없어 현재 값으로 채우지 않는다.
    @ApiProperty({
        required: false,
        example: '200',
        description: '변경한 활동 ID. FO-234 배포 전에 저장된 응답에는 없다.',
    })
    activity_id?: string;

    @ApiProperty({
        required: false,
        example: 7,
        description: '변경 전 활동 버전. FO-234 배포 전에 저장된 응답에는 없다.',
    })
    previous_activity_version?: number;

    @ApiProperty({
        required: false,
        example: 8,
        description: '변경 후 활동 버전. FO-234 배포 전에 저장된 응답에는 없다.',
    })
    activity_version?: number;

    @ApiProperty({ type: () => [CommitAppliedItemResDTO] })
    applied: CommitAppliedItemResDTO[];
}

export class CommitStatusResDTO {
    @ApiProperty()
    committed: boolean;

    @ApiProperty({ required: false, nullable: true, type: () => CommitResDTO })
    result: CommitResDTO | null;
}

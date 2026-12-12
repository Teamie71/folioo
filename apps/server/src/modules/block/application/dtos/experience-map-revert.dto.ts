import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { IsBigintId } from 'src/common/decorators/is-bigint-id.decorator';

export class RevertReqDTO {
    @IsOptional()
    @IsBigintId()
    @ApiProperty({
        required: false,
        example: '200',
        description: '되돌릴 활동. 맵 조회의 experienceMeta.revertibleRequestId가 있는 활동이다.',
    })
    activity_id?: string;

    @IsUUID()
    @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
    request_id: string;
}

export class RevertResDTO {
    @ApiProperty({ example: '200' })
    activity_id: string;

    @ApiProperty({ example: 9, description: '되돌린 뒤 활동 버전' })
    activity_version: number;

    @ApiProperty({ example: 44 })
    map_version: number;

    @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
    reverted_request_id: string;

    static of(
        activityId: string,
        activityVersion: string,
        mapVersion: string,
        requestId: string
    ): RevertResDTO {
        const dto = new RevertResDTO();
        dto.activity_id = activityId;
        dto.activity_version = Number(activityVersion);
        dto.map_version = Number(mapVersion);
        dto.reverted_request_id = requestId;
        return dto;
    }
}

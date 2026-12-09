import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Attachment } from '../../domain/attachment.entity';
import {
    ATTACHMENT_LIST_DEFAULT_LIMIT,
    ATTACHMENT_LIST_MAX_LIMIT,
} from '../../domain/attachment-policy';
import { AttachmentResDTO } from './attachment-upload.dto';

export class ListAttachmentsQueryDTO {
    @IsOptional()
    @IsString()
    @MaxLength(200)
    @ApiPropertyOptional({
        description: '이전 응답의 next_cursor. 첫 페이지는 비워 둡니다.',
    })
    cursor?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(ATTACHMENT_LIST_MAX_LIMIT)
    @ApiPropertyOptional({
        example: ATTACHMENT_LIST_DEFAULT_LIMIT,
        description: `한 번에 받을 개수 (기본 ${ATTACHMENT_LIST_DEFAULT_LIMIT}, 최대 ${ATTACHMENT_LIST_MAX_LIMIT})`,
    })
    limit?: number;
}

export class AttachmentListResDTO {
    @ApiProperty({ type: [AttachmentResDTO], description: '최신순. READY 파일만 담습니다.' })
    items: AttachmentResDTO[];

    @ApiProperty({
        nullable: true,
        type: String,
        description: '다음 페이지 cursor. 마지막 페이지면 null입니다.',
    })
    next_cursor: string | null;

    static from(attachments: Attachment[], nextCursor: string | null): AttachmentListResDTO {
        const dto = new AttachmentListResDTO();
        dto.items = attachments.map((attachment) => AttachmentResDTO.from(attachment));
        dto.next_cursor = nextCursor;
        return dto;
    }
}

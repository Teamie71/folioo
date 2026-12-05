import { ApiProperty } from '@nestjs/swagger';
import { IsNumberString, IsUUID } from 'class-validator';
import { Attachment } from '../../domain/attachment.entity';

export class ResolveAttachmentReqDTO {
    @IsNumberString({ no_symbols: true })
    @ApiProperty({ example: '123', description: '사용자 ID. 티켓의 sub' })
    user_id: string;

    @IsUUID()
    @ApiProperty({
        example: '550e8400-e29b-41d4-a716-446655440000',
        description: '이번 턴의 request_id. 티켓의 rid',
    })
    request_id: string;

    @IsUUID()
    @ApiProperty({
        example: '8f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5',
        description: '읽을 첨부 ID. 티켓의 aids에 있는 값',
    })
    attachment_id: string;
}

export class ResolveAttachmentResDTO {
    @ApiProperty({ example: '8f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5' })
    attachment_id: string;

    @ApiProperty({
        description:
            '파일을 내려받는 V4 서명 GET URL. 업로드 당시 generation으로 고정된다. ' +
            '1회용이 아니므로 로그·checkpoint에 남기거나 LLM에 전달하지 않는다.',
    })
    download_url: string;

    @ApiProperty({ description: 'download_url 만료 시각 (5분)' })
    url_expires_at: Date;

    @ApiProperty({ example: '포트폴리오.pdf' })
    filename: string;

    @ApiProperty({ example: 'application/pdf' })
    content_type: string;

    @ApiProperty({ example: 482113 })
    size_bytes: number;

    static from(attachment: Attachment, url: string, expiresAt: Date): ResolveAttachmentResDTO {
        const dto = new ResolveAttachmentResDTO();
        dto.attachment_id = attachment.id;
        dto.download_url = url;
        dto.url_expires_at = expiresAt;
        dto.filename = attachment.filename ?? '';
        dto.content_type = attachment.contentType;
        dto.size_bytes = attachment.sizeBytes;
        return dto;
    }
}

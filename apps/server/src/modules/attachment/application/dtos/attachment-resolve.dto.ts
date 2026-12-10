import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumberString, IsUUID } from 'class-validator';
import { Attachment } from '../../domain/attachment.entity';

export class ResolveAttachmentReqDTO {
    @IsNumberString({ no_symbols: true })
    @ApiProperty({ example: '123', description: '사용자 ID. 티켓의 sub' })
    user_id: string;

    @IsUUID()
    @ApiProperty({
        example: '550e8400-e29b-41d4-a716-446655440000',
        description: '이번 턴의 request_id. 티켓의 rid. 이미 끝난 과거 요청도 다시 조회할 수 있다.',
    })
    request_id: string;
}

/** AI 서버가 실패한 파일을 보고 할 일 */
export type ResolveRecovery = 'stop' | 'retry';

export class ResolvedAttachmentResDTO {
    @ApiProperty({ example: '8f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5' })
    attachment_id: string;

    @ApiProperty({ enum: ['ok', 'error'] })
    status: 'ok' | 'error';

    @ApiPropertyOptional({
        description:
            'ok일 때. 파일을 내려받는 V4 서명 GET URL. 업로드 당시 generation으로 고정된다. ' +
            '1회용이 아니므로 로그·checkpoint에 남기거나 LLM에 전달하지 않는다.',
    })
    download_url?: string;

    @ApiPropertyOptional({ description: 'ok일 때. download_url 만료 시각 (5분)' })
    url_expires_at?: Date;

    @ApiPropertyOptional({ example: '포트폴리오.pdf', description: 'ok일 때' })
    filename?: string;

    @ApiPropertyOptional({ example: 'application/pdf', description: 'ok일 때' })
    content_type?: string;

    @ApiPropertyOptional({ example: 482113, description: 'ok일 때. bytes' })
    size_bytes?: number;

    @ApiPropertyOptional({
        example: 'ATTACHMENT4101',
        description:
            'error일 때. ATTACHMENT4101(삭제됐거나 삭제 예정) / ATTACHMENT4091(READY 아님) / ' +
            'ATTACHMENT502(저장소·URL 발급 일시 오류)',
    })
    code?: string;

    @ApiPropertyOptional({ example: '삭제된 첨부파일입니다.', description: 'error일 때' })
    message?: string;

    @ApiPropertyOptional({
        enum: ['stop', 'retry'],
        description: 'error일 때. stop(이 파일은 읽지 않음) / retry(잠시 후 다시 조회)',
    })
    recovery?: ResolveRecovery;

    static ok(attachment: Attachment, url: string, expiresAt: Date): ResolvedAttachmentResDTO {
        const dto = new ResolvedAttachmentResDTO();
        dto.attachment_id = attachment.id;
        dto.status = 'ok';
        dto.download_url = url;
        dto.url_expires_at = expiresAt;
        dto.filename = attachment.filename ?? '';
        dto.content_type = attachment.contentType;
        dto.size_bytes = attachment.sizeBytes;
        return dto;
    }

    static error(
        attachmentId: string,
        code: string,
        message: string,
        recovery: ResolveRecovery
    ): ResolvedAttachmentResDTO {
        const dto = new ResolvedAttachmentResDTO();
        dto.attachment_id = attachmentId;
        dto.status = 'error';
        dto.code = code;
        dto.message = message;
        dto.recovery = recovery;
        return dto;
    }
}

export class ResolveAttachmentResDTO {
    @ApiProperty({
        type: [ResolvedAttachmentResDTO],
        description:
            '요청에 연결된 첨부. 사용자가 첨부한 순서이며, 실패한 파일도 자기 자리에 둔다.',
    })
    files: ResolvedAttachmentResDTO[];

    static of(files: ResolvedAttachmentResDTO[]): ResolveAttachmentResDTO {
        const dto = new ResolveAttachmentResDTO();
        dto.files = files;
        return dto;
    }
}

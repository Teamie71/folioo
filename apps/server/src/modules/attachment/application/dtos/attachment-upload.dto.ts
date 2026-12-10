import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
import { Attachment } from '../../domain/attachment.entity';
import { AttachmentStatus } from '../../domain/enums/attachment-status.enum';
import {
    ATTACHMENT_FILENAME_MAX_LENGTH,
    ATTACHMENT_SIZE_BYTES_COLUMN_MAX,
} from '../../domain/attachment-policy';
import { SignedUpload } from 'src/common/ports/object-storage.port';

export class CreateAttachmentUploadReqDTO {
    @IsString()
    @IsNotEmpty()
    @MaxLength(ATTACHMENT_FILENAME_MAX_LENGTH)
    @ApiProperty({ example: '포트폴리오.pdf', description: '원래 파일명 (최대 255자)' })
    filename: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    @ApiProperty({
        example: 'application/pdf',
        description:
            'MIME 타입. application/pdf, image/png, image/jpeg, ' +
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document, ' +
            'application/vnd.openxmlformats-officedocument.presentationml.presentation, text/plain, ' +
            'text/markdown만 허용하며 파일 확장자와 맞아야 합니다. ' +
            '브라우저가 .md 파일의 타입을 비워 주면 text/markdown으로 채워 보내 주세요.',
    })
    content_type: string;

    @IsInt()
    @Min(1)
    @Max(ATTACHMENT_SIZE_BYTES_COLUMN_MAX)
    @ApiProperty({
        example: 1048576,
        description:
            '파일 크기(바이트). 용량 제한은 없으며(저장 한계 약 2GB), 실제 업로드 크기와 정확히 같아야 합니다.',
    })
    size_bytes: number;
}

export class AttachmentUploadResDTO {
    @ApiProperty({ description: '첨부파일 id (UUID)' })
    attachment_id: string;

    @ApiProperty({ description: 'GCS V4 서명 PUT URL. 로그에 남기지 마세요.' })
    upload_url: string;

    @ApiProperty({ example: 'PUT' })
    method: 'PUT';

    @ApiProperty({
        description:
            '업로드할 때 그대로 보내야 하는 헤더. 값이 다르면 GCS가 거절합니다. ' +
            'Authorization 헤더나 쿠키는 보내지 마세요.',
        example: {
            'Content-Type': 'application/pdf',
            'x-goog-content-length-range': '1048576,1048576',
            'x-goog-if-generation-match': '0',
        },
    })
    headers: Record<string, string>;

    @ApiProperty({ description: 'upload_url 만료 시각' })
    upload_url_expires_at: Date;

    @ApiProperty({
        description: '이 시각까지 complete를 호출해야 합니다. 지나면 다시 업로드해야 합니다.',
    })
    complete_deadline: Date;

    static from(attachment: Attachment, upload: SignedUpload): AttachmentUploadResDTO {
        const dto = new AttachmentUploadResDTO();
        dto.attachment_id = attachment.id;
        dto.upload_url = upload.url;
        dto.method = 'PUT';
        dto.headers = upload.headers;
        dto.upload_url_expires_at = attachment.uploadUrlExpiresAt;
        dto.complete_deadline = attachment.expiresAt as Date;
        return dto;
    }
}

export class AttachmentResDTO {
    @ApiProperty({ description: '첨부파일 id (UUID)' })
    attachment_id: string;

    @ApiProperty({ example: '포트폴리오.pdf' })
    filename: string;

    @ApiProperty({ example: 'application/pdf' })
    content_type: string;

    @ApiProperty({ example: 1048576 })
    size_bytes: number;

    @ApiProperty({ enum: AttachmentStatus, example: AttachmentStatus.READY })
    status: AttachmentStatus;

    @ApiProperty()
    created_at: Date;

    @ApiProperty({
        nullable: true,
        type: Date,
        description:
            '전송하지 않으면 자동 삭제될 예정 시각. 사용 중이면 늦어질 수 있고, ' +
            '전송한 파일로 확인되면 null이 됩니다. 확정된 삭제 시각으로 보여 주지 마세요.',
    })
    expires_at: Date | null;

    static from(attachment: Attachment): AttachmentResDTO {
        const dto = new AttachmentResDTO();
        dto.attachment_id = attachment.id;
        dto.filename = attachment.filename ?? '';
        dto.content_type = attachment.contentType;
        dto.size_bytes = attachment.sizeBytes;
        dto.status = attachment.status;
        dto.created_at = attachment.createdAt;
        dto.expires_at = attachment.expiresAt;
        return dto;
    }
}

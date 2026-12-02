import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiCommonErrorResponse, ApiCommonResponse } from 'src/common/decorators/swagger.decorator';
import { User } from 'src/common/decorators/user.decorator';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { AttachmentService } from '../application/services/attachment.service';
import {
    AttachmentResDTO,
    AttachmentUploadResDTO,
    CreateAttachmentUploadReqDTO,
} from '../application/dtos/attachment-upload.dto';

@ApiTags('Attachment')
@Controller('attachments')
export class AttachmentController {
    constructor(private readonly attachmentService: AttachmentService) {}

    @Post()
    @ApiOperation({
        summary: '첨부파일 업로드 URL 발급',
        description:
            '파일 형식·크기를 확인하고 PENDING으로 저장한 뒤 GCS PUT 서명 URL을 발급합니다. ' +
            '응답의 headers를 그대로 붙여 upload_url로 PUT한 다음 complete를 호출하세요. ' +
            'PDF, PNG, JPG/JPEG, DOCX, PPTX, TXT만 5MB 이하로 올릴 수 있습니다. ' +
            '활동 id를 받지 않으며 AI 사용 횟수도 차감하지 않습니다. ' +
            '업로드 남용을 막기 위해 최근 1시간 발급 횟수와 업로드 대기 파일 수를 제한합니다.',
    })
    @ApiCommonResponse(AttachmentUploadResDTO)
    @ApiCommonErrorResponse(
        ErrorCode.UNAUTHORIZED,
        ErrorCode.DEACTIVATED_USER,
        ErrorCode.ATTACHMENT_UNSUPPORTED_TYPE,
        ErrorCode.ATTACHMENT_SIZE_EXCEEDED,
        ErrorCode.ATTACHMENT_UPLOAD_RATE_LIMITED,
        ErrorCode.ATTACHMENT_UPLOAD_DISABLED,
        ErrorCode.ATTACHMENT_STORAGE_FAILED
    )
    issueUpload(
        @User('sub') userId: number,
        @Body() body: CreateAttachmentUploadReqDTO
    ): Promise<AttachmentUploadResDTO> {
        return this.attachmentService.issueUpload(userId, {
            filename: body.filename,
            contentType: body.content_type,
            sizeBytes: body.size_bytes,
        });
    }

    @Post(':attachmentId/complete')
    @ApiOperation({
        summary: '첨부파일 업로드 완료 확인',
        description:
            'GCS에 올라간 파일의 크기, Content-Type, 파일 앞부분을 확인하고 READY로 바꿉니다. ' +
            '여러 번 호출해도 안전하며, PUT 응답이 유실되거나 412를 받았을 때도 이 API로 결과를 확인합니다. ' +
            '신청한 정보와 다른 파일이면 삭제 대상으로 바꾸고 400을 반환합니다. ' +
            'READY가 된 파일은 24시간 안에 채팅으로 보내지 않으면 자동 삭제됩니다.',
    })
    @ApiParam({ name: 'attachmentId', description: '첨부파일 id (UUID)' })
    @ApiCommonResponse(AttachmentResDTO)
    @ApiCommonErrorResponse(
        ErrorCode.UNAUTHORIZED,
        ErrorCode.ATTACHMENT_NOT_FOUND,
        ErrorCode.ATTACHMENT_UPLOAD_NOT_FOUND,
        ErrorCode.ATTACHMENT_INVALID_FILE,
        ErrorCode.ATTACHMENT_INVALID_STATUS,
        ErrorCode.ATTACHMENT_UPLOAD_EXPIRED,
        ErrorCode.ATTACHMENT_STORAGE_FAILED
    )
    completeUpload(
        @User('sub') userId: number,
        @Param('attachmentId', new ParseUUIDPipe()) attachmentId: string
    ): Promise<AttachmentResDTO> {
        return this.attachmentService.completeUpload(userId, attachmentId);
    }
}

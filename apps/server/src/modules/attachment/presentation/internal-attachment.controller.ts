import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { ApiCommonErrorResponse, ApiCommonResponse } from 'src/common/decorators/swagger.decorator';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { InternalApiKeyGuard } from 'src/common/guards/internal-api-key.guard';
import { AttachmentLinkService } from '../application/services/attachment-link.service';
import {
    ResolveAttachmentReqDTO,
    ResolveAttachmentResDTO,
} from '../application/dtos/attachment-resolve.dto';

@ApiTags('Attachment - Internal (AI)')
@Controller('internal/attachments')
@Public()
@UseGuards(InternalApiKeyGuard)
@ApiHeader({
    name: 'X-API-Key',
    required: true,
    description: 'AI 서버 콜백용 내부 API 키 (MAIN_BACKEND_API_KEY)',
})
export class InternalAttachmentController {
    constructor(private readonly attachmentLinkService: AttachmentLinkService) {}

    @Post('resolve')
    @ApiOperation({
        summary: '요청에 연결된 첨부의 읽기 URL 발급 (AI 서버용)',
        description:
            '티켓의 sub(user_id)·rid(request_id)·aids(attachment_id)로 연결을 확인하고, ' +
            '업로드 당시 generation으로 고정한 5분짜리 GET URL을 준다. ' +
            'URL 발급에 성공하면 첨부를 24시간 자동 삭제에서 빼고 보관을 확정한다(서명에 실패하면 바꾸지 않는다). ' +
            '여러 번 호출해도 안전하다. ' +
            '실패 응답의 details.recovery: stop(중단) / retry(잠시 후 재시도).',
    })
    @ApiCommonResponse(ResolveAttachmentResDTO)
    @ApiCommonErrorResponse(
        ErrorCode.UNAUTHORIZED,
        ErrorCode.ATTACHMENT_LINK_NOT_FOUND,
        ErrorCode.ATTACHMENT_GONE,
        ErrorCode.ATTACHMENT_INVALID_STATUS,
        ErrorCode.ATTACHMENT_STORAGE_FAILED
    )
    resolve(@Body() body: ResolveAttachmentReqDTO): Promise<ResolveAttachmentResDTO> {
        return this.attachmentLinkService.resolve(
            Number(body.user_id),
            body.request_id,
            body.attachment_id
        );
    }
}

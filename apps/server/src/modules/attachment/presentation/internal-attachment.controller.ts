import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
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
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: '요청에 연결된 첨부들의 읽기 URL 발급 (AI 서버용)',
        description:
            '티켓의 sub(user_id)·rid(request_id)로 요청에 연결된 첨부(최대 5개)를 사용자가 첨부한 순서대로 돌려준다. ' +
            '파일마다 따로 확인해 ok면 업로드 당시 generation으로 고정한 5분짜리 GET URL을, ' +
            'error면 code·message·recovery(stop/retry)를 담는다. 실패한 파일도 순서의 자기 자리에 둔다. ' +
            'URL 발급에 성공한 파일만 24시간 자동 삭제에서 빼고 보관을 확정한다. ' +
            '여러 번 호출해도 안전하고, 이미 끝난 과거 요청도 다시 조회할 수 있다. ' +
            '연결된 첨부가 하나도 없으면(활동 삭제 포함) 404, details.recovery=stop.',
    })
    @ApiCommonResponse(ResolveAttachmentResDTO)
    @ApiCommonErrorResponse(
        ErrorCode.BAD_REQUEST,
        ErrorCode.UNAUTHORIZED,
        ErrorCode.ATTACHMENT_LINK_NOT_FOUND
    )
    resolve(@Body() body: ResolveAttachmentReqDTO): Promise<ResolveAttachmentResDTO> {
        return this.attachmentLinkService.resolve(Number(body.user_id), body.request_id);
    }
}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from 'src/infra/storage/storage.module';
import { AlertModule } from 'src/infra/alert/alert.module';
import { Attachment } from './domain/attachment.entity';
import { ExperienceRequestAttachment } from './domain/experience-request-attachment.entity';
import { AttachmentRepository } from './infrastructure/repositories/attachment.repository';
import { AttachmentConsistencyRepository } from './infrastructure/repositories/attachment-consistency.repository';
import { ExperienceRequestAttachmentRepository } from './infrastructure/repositories/experience-request-attachment.repository';
import { AttachmentService } from './application/services/attachment.service';
import { AttachmentLinkService } from './application/services/attachment-link.service';
import { AttachmentCleanupService } from './application/services/attachment-cleanup.service';
import { AttachmentConsistencyService } from './application/services/attachment-consistency.service';
import { AttachmentController } from './presentation/attachment.controller';
import { InternalAttachmentController } from './presentation/internal-attachment.controller';

// 회원 탈퇴(UserModule)가 이 모듈을 import하므로 순환 참조를 피하도록 UserModule을 import하지 않는다.
// 경험정리 티켓(BlockModule)이 AttachmentLinkService를 쓰므로 BlockModule도 import하지 않는다.
@Module({
    imports: [
        TypeOrmModule.forFeature([Attachment, ExperienceRequestAttachment]),
        StorageModule,
        AlertModule,
    ],
    controllers: [AttachmentController, InternalAttachmentController],
    providers: [
        AttachmentRepository,
        ExperienceRequestAttachmentRepository,
        AttachmentService,
        AttachmentLinkService,
        AttachmentCleanupService,
        AttachmentConsistencyRepository,
        AttachmentConsistencyService,
    ],
    exports: [AttachmentService, AttachmentLinkService],
})
export class AttachmentModule {}

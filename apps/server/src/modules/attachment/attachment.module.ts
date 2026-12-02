import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from 'src/infra/storage/storage.module';
import { Attachment } from './domain/attachment.entity';
import { AttachmentRepository } from './infrastructure/repositories/attachment.repository';
import { AttachmentService } from './application/services/attachment.service';
import { AttachmentController } from './presentation/attachment.controller';

// 회원 탈퇴 연결(FO-190) 때 순환 참조를 피하도록 UserModule을 import하지 않는다.
@Module({
    imports: [TypeOrmModule.forFeature([Attachment]), StorageModule],
    controllers: [AttachmentController],
    providers: [AttachmentRepository, AttachmentService],
    exports: [AttachmentService],
})
export class AttachmentModule {}

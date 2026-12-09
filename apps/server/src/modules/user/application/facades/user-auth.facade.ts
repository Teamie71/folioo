import { Injectable } from '@nestjs/common';
import { Transactional } from 'typeorm-transactional';
import { LogoutUsecase } from 'src/modules/auth/application/usecases/logout.usecase';
import { UserService } from '../services/user.service';
import { AttachmentService } from 'src/modules/attachment/application/services/attachment.service';
import { User } from '../../domain/user.entity';
import { AgreeTermsResDTO } from '../dtos/agree-terms.dto';

@Injectable()
export class UserAuthFacade {
    constructor(
        private readonly userService: UserService,
        private readonly logoutUsecase: LogoutUsecase,
        private readonly attachmentService: AttachmentService
    ) {}

    async withdraw(
        userId: number,
        accessToken: string,
        refreshToken: string | null
    ): Promise<void> {
        const user = await this.userService.unlinkForWithdrawal(userId);
        await this.completeWithdrawal(user);
        await this.logoutUsecase.execute({
            accessToken,
            refreshToken,
        });
    }

    /**
     * 비활성화와 첨부 삭제 예약을 한 트랜잭션에서 처리한다(FO-190).
     * 사용자 행을 먼저 잠가 첨부 업로드 발급(사용자 → 첨부 순서로 잠금)과 겹쳐도
     * 탈퇴 뒤에 새 파일이 남지 않는다. GCS 원본은 첨부 정리 작업이 지운다.
     */
    @Transactional()
    private async completeWithdrawal(user: User): Promise<void> {
        await this.userService.finalizeWithdrawal(user);
        await this.attachmentService.markAllForDeletionOnWithdrawal(user.id);
    }

    @Transactional()
    async onBoarding(
        userId: number,
        isServiceAgreed: boolean,
        isPrivacyAgreed: boolean,
        isMarketingAgreed: boolean
    ): Promise<AgreeTermsResDTO> {
        const agreed = await this.userService.agreeTerms(
            userId,
            isServiceAgreed,
            isPrivacyAgreed,
            isMarketingAgreed
        );

        return agreed;
    }
}

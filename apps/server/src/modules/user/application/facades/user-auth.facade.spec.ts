jest.mock('typeorm-transactional', () => ({
    Transactional: () => (_target: object, _key: string, descriptor: PropertyDescriptor) =>
        descriptor,
}));

import { BusinessException } from 'src/common/exceptions/business.exception';
import { ErrorCode } from 'src/common/exceptions/error-code.enum';
import { UserAuthFacade } from './user-auth.facade';

describe('onboarding without event rewards', () => {
    const userService = { agreeTerms: jest.fn() };
    const facade = new UserAuthFacade(userService as never, {} as never, {} as never);

    beforeEach(() => jest.resetAllMocks());

    it('preserves agreement preferences and response without an Event dependency', async () => {
        const result = {
            isServiceAgreed: true,
            isPrivacyAgreed: true,
            isMarketingAgreed: false,
            marketingAgreedAt: null,
        };
        userService.agreeTerms.mockResolvedValue(result);

        await expect(facade.onBoarding(7, true, true, false)).resolves.toBe(result);
        expect(userService.agreeTerms).toHaveBeenCalledWith(7, true, true, false);
    });

    it('preserves required-terms validation failures', async () => {
        const error = new BusinessException(ErrorCode.REQUIRED_TERMS_NOT_AGREED);
        userService.agreeTerms.mockRejectedValue(error);
        await expect(facade.onBoarding(7, false, true, false)).rejects.toBe(error);
    });
});

describe('withdraw (FO-190)', () => {
    const calls: string[] = [];
    const user = { id: 7 };
    const userService = {
        unlinkForWithdrawal: jest.fn(),
        finalizeWithdrawal: jest.fn(),
    };
    const logoutUsecase = { execute: jest.fn() };
    const attachmentService = { markAllForDeletionOnWithdrawal: jest.fn() };
    const facade = new UserAuthFacade(
        userService as never,
        logoutUsecase as never,
        attachmentService as never
    );

    beforeEach(() => {
        jest.resetAllMocks();
        calls.length = 0;
        userService.unlinkForWithdrawal.mockImplementation(() => {
            calls.push('unlink');
            return Promise.resolve(user);
        });
        userService.finalizeWithdrawal.mockImplementation(() => {
            calls.push('deactivate');
            return Promise.resolve();
        });
        attachmentService.markAllForDeletionOnWithdrawal.mockImplementation(() => {
            calls.push('attachments');
            return Promise.resolve(2);
        });
        logoutUsecase.execute.mockImplementation(() => {
            calls.push('logout');
            return Promise.resolve();
        });
    });

    it('소셜 연결 해제 → 비활성화 → 첨부 삭제 예약 → 로그아웃 순서로 처리한다', async () => {
        await facade.withdraw(7, 'access', 'refresh');
        expect(calls).toEqual(['unlink', 'deactivate', 'attachments', 'logout']);
        expect(userService.finalizeWithdrawal).toHaveBeenCalledWith(user);
        expect(attachmentService.markAllForDeletionOnWithdrawal).toHaveBeenCalledWith(7);
    });

    it('소셜 연결 해제에 실패하면 비활성화와 첨부 처리를 하지 않는다', async () => {
        userService.unlinkForWithdrawal.mockRejectedValue(new Error('unlink failed'));
        await expect(facade.withdraw(7, 'access', null)).rejects.toThrow('unlink failed');
        expect(userService.finalizeWithdrawal).not.toHaveBeenCalled();
        expect(attachmentService.markAllForDeletionOnWithdrawal).not.toHaveBeenCalled();
        expect(logoutUsecase.execute).not.toHaveBeenCalled();
    });

    it('첨부 삭제 예약에 실패하면 로그아웃하지 않는다(트랜잭션이 비활성화까지 롤백한다)', async () => {
        attachmentService.markAllForDeletionOnWithdrawal.mockRejectedValue(
            new Error('lock timeout')
        );
        await expect(facade.withdraw(7, 'access', null)).rejects.toThrow('lock timeout');
        expect(logoutUsecase.execute).not.toHaveBeenCalled();
    });
});

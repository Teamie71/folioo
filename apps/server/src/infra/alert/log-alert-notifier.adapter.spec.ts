const captureMessage = jest.fn();
jest.mock('@sentry/nestjs', () => ({
    captureMessage: (...args: unknown[]): void => {
        captureMessage(...args);
    },
}));
import { Logger } from '@nestjs/common';
import { LogAlertNotifier } from './log-alert-notifier.adapter';

describe('LogAlertNotifier (FO-192)', () => {
    let errorLog: jest.SpyInstance;

    beforeEach(() => {
        jest.resetAllMocks();
        errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    });

    afterAll(() => jest.restoreAllMocks());

    const alert = {
        key: 'attachment-consistency.mismatch',
        title: '첨부 GCS·DB 불일치 발견',
        lines: ['환경: dev', 'GCS에만 있는 파일: 1건'],
        data: { orphan: 1 },
    };

    it('error 로그와 Sentry warning 이벤트를 남긴다', async () => {
        await new LogAlertNotifier().notify(alert);

        expect(errorLog).toHaveBeenCalledWith(
            '[attachment-consistency.mismatch] 첨부 GCS·DB 불일치 발견 | 환경: dev | GCS에만 있는 파일: 1건'
        );
        expect(captureMessage).toHaveBeenCalledWith('첨부 GCS·DB 불일치 발견', {
            level: 'warning',
            tags: {
                component: 'operational-alert',
                'alert.key': 'attachment-consistency.mismatch',
            },
            fingerprint: ['operational-alert', 'attachment-consistency.mismatch'],
            extra: { lines: alert.lines, orphan: 1 },
        });
    });

    it('Sentry 전송이 실패해도 예외를 던지지 않는다', async () => {
        captureMessage.mockImplementation(() => {
            throw new Error('sentry down');
        });
        await expect(new LogAlertNotifier().notify(alert)).resolves.toBeUndefined();
    });
});

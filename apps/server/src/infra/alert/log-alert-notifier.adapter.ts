import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { AlertNotifierPort, OperationalAlert } from 'src/common/ports/alert-notifier.port';

/**
 * 운영 알림을 error 로그와 Sentry 이벤트로 남긴다 (FO-192).
 *
 * Sentry 이벤트는 warning으로 보낸다. FO-102는 Sentry의 error·fatal 이벤트를 디스코드로 전달하는데,
 * 디스코드 직접 전송 구현을 이 포트에 붙였을 때 같은 알림이 두 번 가지 않게 하기 위해서다.
 * 알림 종류(key)마다 고정 fingerprint로 Sentry 이슈 하나에 묶는다.
 */
@Injectable()
export class LogAlertNotifier extends AlertNotifierPort {
    private readonly logger = new Logger('OperationalAlert');

    notify(alert: OperationalAlert): Promise<void> {
        this.logger.error(`[${alert.key}] ${alert.title} | ${alert.lines.join(' | ')}`);
        try {
            Sentry.captureMessage(alert.title, {
                level: 'warning',
                tags: { component: 'operational-alert', 'alert.key': alert.key },
                fingerprint: ['operational-alert', alert.key],
                extra: { lines: alert.lines, ...alert.data },
            });
        } catch (error) {
            this.logger.warn(
                `운영 알림 Sentry 전송 실패: ${error instanceof Error ? error.message : String(error)}`
            );
        }
        return Promise.resolve();
    }
}

import { Module } from '@nestjs/common';
import { AlertNotifierPort } from 'src/common/ports/alert-notifier.port';
import { LogAlertNotifier } from './log-alert-notifier.adapter';

@Module({
    providers: [
        LogAlertNotifier,
        {
            provide: AlertNotifierPort,
            useExisting: LogAlertNotifier,
        },
    ],
    exports: [AlertNotifierPort],
})
export class AlertModule {}

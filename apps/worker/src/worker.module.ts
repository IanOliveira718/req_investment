import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { validateWorkerEnv, WorkerEnv } from './config/env';
import { MaintenanceJobs } from './maintenance/maintenance';
import { EmailSender } from './notifications/email.ports';
import { FileSystemEmailSender, SmtpEmailSender } from './notifications/email-senders';
import { NotificationDirectory } from './notifications/notification-directory';
import { NotificationHandler } from './notifications/notification-handler';
import { OutboxRelay } from './outbox/outbox-relay';
import { ScheduledMessageDispatcher } from './prepaid-card-topups/scheduled-message-dispatcher';
import { TopupNotificationHandler } from './prepaid-card-topups/topup-notifications';
import { LocalFileStorage } from './shared/file-storage';
import { PrismaService } from './shared/prisma.service';

const REDACTED_PATHS = ['*.email', '*.token', '*.password', '*.to', '*.cc', '*.extraTo', '*.recipients'];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateWorkerEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<WorkerEnv, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
          transport:
            config.get('NODE_ENV', { infer: true }) === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
  ],
  providers: [
    PrismaService,
    NotificationDirectory,
    NotificationHandler,
    TopupNotificationHandler,
    OutboxRelay,
    ScheduledMessageDispatcher,
    LocalFileStorage,
    MaintenanceJobs,
    {
      provide: EmailSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<WorkerEnv, true>) =>
        config.get('EMAIL_DRIVER', { infer: true }) === 'smtp'
          ? new SmtpEmailSender(config)
          : new FileSystemEmailSender(config),
    },
  ],
})
export class WorkerModule {}

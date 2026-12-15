import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '../../config/env';
import { AttachmentAccessRegistry } from '../attachments/application/attachment-access';
import { AttachmentsModule } from '../attachments/attachments.module';
import { CancelTopupUseCase } from './application/cancel-topup.use-case';
import { ConcludeAccountingUseCase } from './application/conclude-accounting.use-case';
import { ConcludeFiscalUseCase } from './application/conclude-fiscal.use-case';
import { CreateTopupDraftUseCase } from './application/create-topup-draft.use-case';
import { GetTopupUseCase } from './application/get-topup.use-case';
import { CheckDuplicateNotesUseCase, ListTopupsUseCase } from './application/list-topups.use-case';
import { ManageTopupMessageUseCase } from './application/manage-topup-message.use-case';
import { RegisterTopupUseCase } from './application/register-topup.use-case';
import { ReturnTopupUseCase } from './application/return-topup.use-case';
import { SubmitTopupUseCase } from './application/submit-topup.use-case';
import { canViewTopup } from './application/topup-access-policy';
import { TopupEventPublisher } from './application/topup-event-publisher';
import { TopupMessageSettings } from './application/topup-message';
import { TopupStore } from './application/topup-store';
import { TopupQueries } from './application/topup.queries';
import { UpdateTopupDraftUseCase } from './application/update-topup-draft.use-case';
import {
  PrepaidCardTopupRepository,
  ScheduledMessageRepository,
  TOPUP_OWNER_TYPE,
  TopupReferenceData,
} from './domain/prepaid-card-topup.ports';
import {
  PrismaPrepaidCardTopupRepository,
  PrismaScheduledMessageRepository,
  PrismaTopupReferenceData,
} from './infrastructure/prisma-prepaid-card-topup.repository';
import { PrismaTopupQueries } from './infrastructure/prisma-topup.queries';
import {
  PrepaidCardTopupDetailBffController,
  PrepaidCardTopupsController,
} from './presentation/prepaid-card-topups.controller';

@Module({
  imports: [AttachmentsModule],
  controllers: [PrepaidCardTopupsController, PrepaidCardTopupDetailBffController],
  providers: [
    CreateTopupDraftUseCase,
    UpdateTopupDraftUseCase,
    SubmitTopupUseCase,
    CancelTopupUseCase,
    ConcludeAccountingUseCase,
    ReturnTopupUseCase,
    ConcludeFiscalUseCase,
    RegisterTopupUseCase,
    ManageTopupMessageUseCase,
    GetTopupUseCase,
    ListTopupsUseCase,
    CheckDuplicateNotesUseCase,
    TopupStore,
    TopupEventPublisher,
    { provide: PrepaidCardTopupRepository, useClass: PrismaPrepaidCardTopupRepository },
    { provide: TopupReferenceData, useClass: PrismaTopupReferenceData },
    { provide: ScheduledMessageRepository, useClass: PrismaScheduledMessageRepository },
    { provide: TopupQueries, useClass: PrismaTopupQueries },
    {
      provide: TopupMessageSettings,
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) =>
        new TopupMessageSettings(config.get('TOPUP_MESSAGE_ALLOWED_DOMAINS', { infer: true })),
    },
  ],
})
export class PrepaidCardTopupsModule implements OnModuleInit {
  constructor(
    private readonly attachmentAccess: AttachmentAccessRegistry,
    private readonly queries: TopupQueries,
  ) {}

  /** Anexos da solicitação seguem a mesma regra de visibilidade da solicitação. */
  onModuleInit(): void {
    this.attachmentAccess.register(TOPUP_OWNER_TYPE, async (ownerId, user) => {
      const access = await this.queries.access(ownerId);
      return access !== null && canViewTopup(access, user);
    });
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { TopupRegistrationRequest } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { ScheduledMessageRepository, TOPUP_OWNER_TYPE } from '../domain/prepaid-card-topup.ports';
import { MessageActions, TopupEventPublisher } from './topup-event-publisher';
import { assertAllowedRecipients, describeMessageChanges, toMessageState, TopupMessageSettings } from './topup-message';
import { assertSystemRole, TopupStore } from './topup-store';

/**
 * Etapa 4: Financeiro registra a recarga (valor, data, comprovantes) e agenda a mensagem
 * ao solicitante/portador. O envio é feito pelo worker na data/hora agendada.
 */
@Injectable()
export class RegisterTopupUseCase {
  private readonly logger = new Logger(RegisterTopupUseCase.name);

  constructor(
    private readonly store: TopupStore,
    private readonly messages: ScheduledMessageRepository,
    private readonly publisher: TopupEventPublisher,
    private readonly settings: TopupMessageSettings,
  ) {}

  @Transactional()
  async execute(id: string, body: TopupRegistrationRequest, actor: AuthUser): Promise<void> {
    assertSystemRole(actor, 'FINANCEIRO');
    assertAllowedRecipients(body.message, this.settings);
    const { topup, before } = await this.store.load(id);
    topup.registerTopup(actor.userId, {
      amount: body.toppedUpAmount,
      date: body.toppedUpAt,
      justification: body.topupJustification,
      receiptAttachmentIds: body.receiptAttachmentIds,
    });
    await this.store.assertAttachments(topup.snapshot, actor.userId);
    await this.store.save(topup, before, actor.userId);
    const message = toMessageState(body.message, {
      id: null,
      ownerId: id,
      attachmentIds: body.receiptAttachmentIds,
      createdById: actor.userId,
    });
    await this.messages.create(TOPUP_OWNER_TYPE, message);
    await this.publisher.record(id, actor.userId, MessageActions.scheduled, describeMessageChanges(null, message), null);
    this.logger.log({ topupId: id, userId: actor.userId }, 'prepaid card topup registered');
  }
}

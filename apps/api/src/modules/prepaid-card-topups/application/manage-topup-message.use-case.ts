import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { ScheduledMessageRequest } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { TopupSelfApprovalError, TopupStatusError } from '../domain/prepaid-card-topup.errors';
import { ScheduledMessageRepository, TOPUP_OWNER_TYPE } from '../domain/prepaid-card-topup.ports';
import { MessageActions, TopupEventPublisher } from './topup-event-publisher';
import { assertAllowedRecipients, describeMessageChanges, toMessageState, TopupMessageSettings } from './topup-message';
import { assertSystemRole, TopupStore } from './topup-store';

const MESSAGE_LOCKED = 'A mensagem já foi enviada ou está sendo enviada e não pode mais ser alterada';

/** Financeiro edita, reagenda ou cancela a mensagem enquanto ela não foi enviada. */
@Injectable()
export class ManageTopupMessageUseCase {
  constructor(
    private readonly store: TopupStore,
    private readonly messages: ScheduledMessageRepository,
    private readonly publisher: TopupEventPublisher,
    private readonly settings: TopupMessageSettings,
  ) {}

  @Transactional()
  async update(id: string, body: ScheduledMessageRequest, actor: AuthUser): Promise<void> {
    assertAllowedRecipients(body, this.settings);
    await this.assertCanManage(id, actor);
    const current = await this.messages.findLatest(TOPUP_OWNER_TYPE, id);
    if (!current) {
      throw new TopupStatusError();
    }
    const next = toMessageState(body, {
      id: current.status === 'CANCELED' ? null : current.id,
      ownerId: id,
      attachmentIds: current.attachmentIds,
      createdById: actor.userId,
    });
    if (current.status === 'CANCELED') {
      // Mensagem cancelada não volta: agenda uma nova (a cancelada fica no histórico).
      await this.messages.create(TOPUP_OWNER_TYPE, next);
      await this.publisher.record(id, actor.userId, MessageActions.scheduled, describeMessageChanges(null, next), null);
      return;
    }
    if (!(await this.messages.updateIfEditable(next))) {
      throw new TopupStatusError(MESSAGE_LOCKED);
    }
    await this.publisher.record(id, actor.userId, MessageActions.updated, describeMessageChanges(current, next), null);
  }

  @Transactional()
  async cancel(id: string, actor: AuthUser): Promise<void> {
    await this.assertCanManage(id, actor);
    const current = await this.messages.findLatest(TOPUP_OWNER_TYPE, id);
    if (!current || current.status === 'CANCELED') {
      throw new TopupStatusError('Não há mensagem agendada para cancelar');
    }
    const next = { ...current, status: 'CANCELED' as const };
    if (!(await this.messages.updateIfEditable(next))) {
      throw new TopupStatusError(MESSAGE_LOCKED);
    }
    await this.publisher.record(id, actor.userId, MessageActions.canceled, describeMessageChanges(current, next), null);
  }

  private async assertCanManage(id: string, actor: AuthUser): Promise<void> {
    assertSystemRole(actor, 'FINANCEIRO');
    const { topup } = await this.store.load(id);
    const state = topup.snapshot;
    if (state.requesterId === actor.userId) {
      throw new TopupSelfApprovalError();
    }
    if (state.status !== 'TOPUP_SCHEDULED') {
      throw new TopupStatusError();
    }
  }
}

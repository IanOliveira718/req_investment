import { Injectable } from '@nestjs/common';
import type { FieldChange } from '@reqinv/contracts';
import { AuditTrail, Outbox, RequestMetadata } from '../../../shared/application/ports';
import type { TopupEvent } from '../domain/prepaid-card-topup';

export const TOPUP_ENTITY = 'PREPAID_CARD_TOPUP';

export const TopupActions = {
  created: 'prepaid-card-topup.created',
  updated: 'prepaid-card-topup.updated',
  submitted: 'prepaid-card-topup.submitted',
  'accounting-concluded': 'prepaid-card-topup.accounting-concluded',
  returned: 'prepaid-card-topup.returned',
  'fiscal-concluded': 'prepaid-card-topup.fiscal-concluded',
  'topup-registered': 'prepaid-card-topup.topup-registered',
  canceled: 'prepaid-card-topup.canceled',
} as const satisfies Record<TopupEvent['type'], string>;

export const MessageActions = {
  scheduled: 'prepaid-card-topup.message-scheduled',
  updated: 'prepaid-card-topup.message-updated',
  canceled: 'prepaid-card-topup.message-canceled',
} as const;

/** Eventos que geram e-mail (o worker trata cada um). */
const NOTIFIED_EVENTS: ReadonlySet<TopupEvent['type']> = new Set([
  'submitted',
  'accounting-concluded',
  'returned',
  'fiscal-concluded',
  'canceled',
]);

function commentOf(event: TopupEvent): string | null {
  switch (event.type) {
    case 'returned':
      return event.reason;
    case 'canceled':
      return event.comment;
    case 'submitted':
      return event.isResubmission ? `Reenvio: ${event.reviewedCount} nota(s) voltam para análise` : null;
    case 'fiscal-concluded':
      return `${event.acceptedCount} nota(s) aceita(s), ${event.rejectedCount} rejeitada(s)`;
    default:
      return null;
  }
}

/**
 * Traduz eventos de domínio em LOG (trilha de auditoria) + outbox, na transação do use case.
 * As mudanças "antes → depois" da ação ficam no primeiro evento registrado.
 */
@Injectable()
export class TopupEventPublisher {
  constructor(
    private readonly audit: AuditTrail,
    private readonly outbox: Outbox,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  async publish(input: { topupId: string; actorId: string; events: TopupEvent[]; changes: FieldChange[] }): Promise<void> {
    let pendingChanges: FieldChange[] | undefined = input.changes;
    for (const event of input.events) {
      // Salvar sem alterar nada não gera LOG.
      if (event.type === 'updated' && input.changes.length === 0) {
        continue;
      }
      const action = TopupActions[event.type];
      const comment = commentOf(event);
      await this.record(input.topupId, input.actorId, action, pendingChanges, comment);
      pendingChanges = undefined;
      if (NOTIFIED_EVENTS.has(event.type)) {
        await this.outbox.add({
          type: action,
          payload: {
            topupId: input.topupId,
            actorId: input.actorId,
            comment,
            ...(event.type === 'returned' ? { origin: event.origin } : {}),
            ...(event.type === 'fiscal-concluded' ? { rejectedCount: event.rejectedCount } : {}),
            ...(event.type === 'canceled' ? { byAdmin: event.byAdmin } : {}),
          },
        });
      }
    }
  }

  async record(
    topupId: string,
    actorId: string,
    action: string,
    changes: FieldChange[] | undefined,
    comment: string | null,
  ): Promise<void> {
    await this.audit.record({
      entityType: TOPUP_ENTITY,
      entityId: topupId,
      action,
      actorId,
      changes,
      comment,
      ipAddress: this.requestMetadata.ipAddress(),
    });
  }
}

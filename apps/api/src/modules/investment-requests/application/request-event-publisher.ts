import { Injectable } from '@nestjs/common';
import type { FieldChange } from '@reqinv/contracts';
import { AuditTrail, Outbox, RequestMetadata } from '../../../shared/application/ports';
import type { InvestmentRequestEvent } from '../domain/investment-request';

export const INVESTMENT_REQUEST_ENTITY = 'INVESTMENT_REQUEST';

/** Tipos de evento do outbox (consumidos pelo worker de notificações). */
export const InvestmentRequestOutboxEvents = {
  created: 'investment-request.created',
  updated: 'investment-request.updated',
  'controladoria-approved': 'investment-request.controladoria-approved',
  'area-approved': 'investment-request.area-approved',
  rejected: 'investment-request.rejected',
  approved: 'investment-request.approved',
  canceled: 'investment-request.canceled',
} as const satisfies Record<InvestmentRequestEvent['type'], string>;

/**
 * Traduz eventos de domínio em trilha de auditoria + mensagens do outbox,
 * dentro da transação do use case (consistência entre mudança e efeitos colaterais).
 */
@Injectable()
export class RequestEventPublisher {
  constructor(
    private readonly audit: AuditTrail,
    private readonly outbox: Outbox,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  async publish(input: {
    requestId: string;
    actorId: string;
    events: InvestmentRequestEvent[];
    describedChanges?: FieldChange[];
  }): Promise<void> {
    for (const event of input.events) {
      const action = InvestmentRequestOutboxEvents[event.type];
      const comment = 'comment' in event ? event.comment : null;
      const changes = event.type === 'updated' ? (input.describedChanges ?? []) : undefined;
      await this.audit.record({
        entityType: INVESTMENT_REQUEST_ENTITY,
        entityId: input.requestId,
        action,
        actorId: input.actorId,
        changes,
        comment,
        ipAddress: this.requestMetadata.ipAddress(),
      });
      await this.outbox.add({
        type: action,
        payload: {
          requestId: input.requestId,
          actorId: input.actorId,
          comment,
          ...(event.type === 'area-approved' || event.type === 'rejected' ? { areaId: event.areaId } : {}),
          ...(event.type === 'controladoria-approved' ? { nextAreaIds: event.nextAreaIds } : {}),
          ...(changes ? { changes } : {}),
        },
      });
    }
  }
}

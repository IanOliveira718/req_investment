import { Injectable } from '@nestjs/common';
import type { SystemAreaKey } from '@reqinv/contracts';
import { AttachmentLinker, AttachmentRequirement } from '../../attachments/application/attachment-linker';
import { hasSystemRole, type AuthUser } from '../../../shared/application/auth-user';
import { AccessDeniedError, ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { PrepaidCardTopup, type TopupState } from '../domain/prepaid-card-topup';
import { TopupValidationError } from '../domain/prepaid-card-topup.errors';
import { PrepaidCardTopupRepository, TOPUP_OWNER_TYPE, TopupReferenceData } from '../domain/prepaid-card-topup.ports';
import { describeTopupChanges } from './topup-changes';
import { TopupEventPublisher } from './topup-event-publisher';
import { TopupQueries } from './topup.queries';

export const TOPUP_LABEL = 'Solicitação de recarga';

const ROLE_LABELS: Record<SystemAreaKey, string> = {
  CONTROLADORIA: 'Controladoria',
  CONTABIL: 'Contábil',
  FISCAL: 'Fiscal',
  FINANCEIRO: 'Financeiro',
};

export function assertSystemRole(user: AuthUser, role: SystemAreaKey): void {
  if (!hasSystemRole(user, role)) {
    throw new AccessDeniedError(`Somente membros da área ${ROLE_LABELS[role]} podem executar esta etapa`);
  }
}

/** Anexos do estado, por tipo (usado para validar e vincular). */
export function attachmentRequirements(state: TopupState): AttachmentRequirement[] {
  return [
    { kind: 'SALDO_CARTAO', ids: state.header.balanceAttachmentId ? [state.header.balanceAttachmentId] : [] },
    { kind: 'EXTRATO', ids: state.header.statementAttachmentIds },
    { kind: 'COMPROVANTE_RECARGA', ids: state.receiptAttachmentIds },
    {
      kind: 'NOTA_FISCAL',
      ids: state.expenses.flatMap((expense) => (expense.fields.attachmentId ? [expense.fields.attachmentId] : [])),
    },
  ];
}

function allAttachmentIds(state: TopupState): string[] {
  return attachmentRequirements(state).flatMap((requirement) => requirement.ids);
}

function costCenterIdsOf(state: TopupState): string[] {
  return state.expenses.flatMap((expense) => (expense.fields.costCenterId ? [expense.fields.costCenterId] : []));
}

/**
 * Carrega e grava o agregado com os efeitos comuns a todas as ações:
 * vínculo de anexos, LOG com "antes → depois" e outbox — tudo na transação do use case.
 */
@Injectable()
export class TopupStore {
  constructor(
    private readonly repository: PrepaidCardTopupRepository,
    private readonly referenceData: TopupReferenceData,
    private readonly queries: TopupQueries,
    private readonly linker: AttachmentLinker,
    private readonly publisher: TopupEventPublisher,
  ) {}

  async load(id: string): Promise<{ topup: PrepaidCardTopup; before: TopupState; seq: number; createdAt: Date }> {
    const stored = await this.repository.findById(id);
    if (!stored) {
      throw new ResourceNotFoundError(TOPUP_LABEL);
    }
    return {
      topup: PrepaidCardTopup.restore(structuredClone(stored.state)),
      before: stored.state,
      seq: stored.seq,
      createdAt: stored.createdAt,
    };
  }

  /** Centros de custo e categorias informados nas linhas não aceitas precisam estar ativos. */
  async assertReferences(state: TopupState): Promise<void> {
    const editable = state.expenses.filter((expense) => expense.fiscal.status !== 'ACCEPTED');
    const costCenterIds = [...new Set(editable.flatMap((expense) => (expense.fields.costCenterId ? [expense.fields.costCenterId] : [])))];
    const active = await this.referenceData.activeCostCenterIds(costCenterIds);
    if (costCenterIds.some((id) => !active.has(id))) {
      throw new TopupValidationError('cost-center-inactive', 'Um dos centros de custo informados não existe ou está inativo');
    }
    const categories = editable.flatMap((expense) => (expense.fields.category ? [expense.fields.category] : []));
    if (categories.length > 0) {
      const activeCategories = await this.referenceData.activeCategories();
      if (categories.some((category) => !activeCategories.has(category))) {
        throw new TopupValidationError('category-inactive', 'Uma das categorias informadas não existe ou está inativa');
      }
    }
  }

  async assertAttachments(state: TopupState, actorId: string): Promise<void> {
    await this.linker.assertUsable(attachmentRequirements(state), { actorId, ownerType: TOPUP_OWNER_TYPE, ownerId: state.id });
  }

  async create(topup: PrepaidCardTopup, actorId: string): Promise<{ id: string; seq: number; createdAt: Date }> {
    const state = topup.snapshot;
    const created = await this.repository.create(state);
    await this.linker.sync(TOPUP_OWNER_TYPE, created.id, allAttachmentIds(state), []);
    await this.publish(created.id, null, topup, actorId);
    return created;
  }

  async save(topup: PrepaidCardTopup, before: TopupState, actorId: string): Promise<void> {
    const state = topup.snapshot;
    if (!state.id) {
      throw new Error('Topup must have an id to be saved');
    }
    await this.repository.save(state);
    await this.linker.sync(TOPUP_OWNER_TYPE, state.id, allAttachmentIds(state), allAttachmentIds(before));
    await this.publish(state.id, before, topup, actorId);
  }

  private async publish(id: string, before: TopupState | null, topup: PrepaidCardTopup, actorId: string): Promise<void> {
    const after = topup.snapshot;
    const states = before ? [before, after] : [after];
    const names = await this.queries.names(
      [...new Set(states.flatMap(costCenterIdsOf))],
      [...new Set(states.flatMap(allAttachmentIds))],
    );
    const changes = describeTopupChanges(before, after, names);
    await this.publisher.publish({ topupId: id, actorId, events: topup.pullEvents(), changes });
  }
}

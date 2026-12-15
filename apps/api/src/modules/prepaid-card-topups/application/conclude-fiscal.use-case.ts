import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { FiscalConclusionRequest } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { Clock } from '../../../shared/domain/clock';
import { assertSystemRole, TopupStore } from './topup-store';

/**
 * Etapa 3: Fiscal aceita ou rejeita cada nota em análise.
 * Qualquer rejeição devolve ao solicitante (e avisa o Contábil); tudo aceito segue para o Financeiro.
 */
@Injectable()
export class ConcludeFiscalUseCase {
  constructor(
    private readonly store: TopupStore,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(id: string, body: FiscalConclusionRequest, actor: AuthUser): Promise<void> {
    assertSystemRole(actor, 'FISCAL');
    const { topup, before } = await this.store.load(id);
    topup.concludeFiscal(
      actor.userId,
      body.expenses.map((decision) => ({
        expenseId: decision.id,
        decision: decision.decision,
        rejectionReason: decision.rejectionReason,
        rejectionDetail: decision.rejectionDetail,
        supplierRegistration: decision.supplierRegistration,
        protheusSupplierCode: decision.protheusSupplierCode,
        protheusSupplierStore: decision.protheusSupplierStore,
        documentType: decision.documentType,
      })),
      this.clock.now(),
    );
    await this.store.save(topup, before, actor.userId);
  }
}

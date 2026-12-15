import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { AccountingConclusionRequest } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { Clock } from '../../../shared/domain/clock';
import { assertSystemRole, TopupStore } from './topup-store';

/** Etapa 2: Contábil informa conta contábil/centro de custo por nota e o lançamento no Protheus. */
@Injectable()
export class ConcludeAccountingUseCase {
  constructor(
    private readonly store: TopupStore,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(id: string, body: AccountingConclusionRequest, actor: AuthUser): Promise<void> {
    assertSystemRole(actor, 'CONTABIL');
    const { topup, before } = await this.store.load(id);
    topup.concludeAccounting(
      actor.userId,
      { document: body.accountingDocument, date: body.accountingDate, notes: body.accountingNotes, expenses: body.expenses },
      this.clock.now(),
    );
    await this.store.assertReferences(topup.snapshot);
    await this.store.save(topup, before, actor.userId);
  }
}

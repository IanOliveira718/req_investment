import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { AuthUser } from '../../../shared/application/auth-user';
import { assertSystemRole, TopupStore } from './topup-store';

/** Etapa 2: Contábil devolve a solicitação ao solicitante, com motivo. */
@Injectable()
export class ReturnTopupUseCase {
  constructor(private readonly store: TopupStore) {}

  @Transactional()
  async execute(id: string, reason: string, actor: AuthUser): Promise<void> {
    assertSystemRole(actor, 'CONTABIL');
    const { topup, before } = await this.store.load(id);
    topup.returnFromAccounting(actor.userId, reason);
    await this.store.save(topup, before, actor.userId);
  }
}

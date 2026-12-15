import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { AuthUser } from '../../../shared/application/auth-user';
import { TopupStore } from './topup-store';

/** Solicitante cancela rascunho/devolvida; administrador (EDITOR) cancela até a recarga ser feita. */
@Injectable()
export class CancelTopupUseCase {
  constructor(private readonly store: TopupStore) {}

  @Transactional()
  async execute(id: string, comment: string | null, actor: AuthUser): Promise<void> {
    const { topup, before } = await this.store.load(id);
    topup.cancel({ userId: actor.userId, isAdminEditor: actor.adminRole === 'EDITOR' }, comment);
    await this.store.save(topup, before, actor.userId);
  }
}

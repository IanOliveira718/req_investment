import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { TopupPayload } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { TopupStore } from './topup-store';

/** Etapa 1: salva alterações do rascunho ou de uma solicitação devolvida. */
@Injectable()
export class UpdateTopupDraftUseCase {
  constructor(private readonly store: TopupStore) {}

  @Transactional()
  async execute(id: string, payload: TopupPayload, actor: AuthUser): Promise<void> {
    const { topup, before } = await this.store.load(id);
    topup.updateDraft(actor.userId, payload);
    await this.store.assertReferences(topup.snapshot);
    await this.store.assertAttachments(topup.snapshot, actor.userId);
    await this.store.save(topup, before, actor.userId);
  }
}

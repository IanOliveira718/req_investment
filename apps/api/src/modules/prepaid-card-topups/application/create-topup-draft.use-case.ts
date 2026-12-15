import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { formatTopupCode, type TopupPayload } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { PrepaidCardTopup } from '../domain/prepaid-card-topup';
import { TopupStore } from './topup-store';

/** Etapa 1: cria a solicitação como rascunho (qualquer usuário autenticado pode solicitar). */
@Injectable()
export class CreateTopupDraftUseCase {
  private readonly logger = new Logger(CreateTopupDraftUseCase.name);

  constructor(private readonly store: TopupStore) {}

  @Transactional()
  async execute(payload: TopupPayload, actor: AuthUser): Promise<{ id: string; code: string }> {
    const topup = PrepaidCardTopup.createDraft(actor.userId, payload);
    await this.store.assertReferences(topup.snapshot);
    await this.store.assertAttachments(topup.snapshot, actor.userId);
    const created = await this.store.create(topup, actor.userId);
    this.logger.log({ topupId: created.id, userId: actor.userId }, 'prepaid card topup draft created');
    return { id: created.id, code: formatTopupCode(created.seq, created.createdAt) };
  }
}

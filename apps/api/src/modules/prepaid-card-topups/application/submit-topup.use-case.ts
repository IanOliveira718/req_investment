import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { TopupPayload } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { Clock } from '../../../shared/domain/clock';
import { TopupStore } from './topup-store';

/** Etapa 1: grava o formulário e envia para o Contábil (primeiro envio ou reenvio após devolução). */
@Injectable()
export class SubmitTopupUseCase {
  private readonly logger = new Logger(SubmitTopupUseCase.name);

  constructor(
    private readonly store: TopupStore,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(id: string, payload: TopupPayload, actor: AuthUser): Promise<void> {
    const { topup, before } = await this.store.load(id);
    topup.updateDraft(actor.userId, payload);
    await this.store.assertReferences(topup.snapshot);
    await this.store.assertAttachments(topup.snapshot, actor.userId);
    topup.submit(actor.userId, this.clock.now());
    await this.store.save(topup, before, actor.userId);
    this.logger.log({ topupId: id, userId: actor.userId }, 'prepaid card topup submitted');
  }
}

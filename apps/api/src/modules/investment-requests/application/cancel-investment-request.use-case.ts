import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { AuthUser } from '../../../shared/application/auth-user';
import { Clock } from '../../../shared/domain/clock';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { InvestmentRequestRepository } from '../domain/investment-request.ports';
import { RequestEventPublisher } from './request-event-publisher';

@Injectable()
export class CancelInvestmentRequestUseCase {
  constructor(
    private readonly repository: InvestmentRequestRepository,
    private readonly publisher: RequestEventPublisher,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(requestId: string, comment: string | null, actor: AuthUser): Promise<void> {
    const request = await this.repository.findById(requestId);
    if (!request) {
      throw new ResourceNotFoundError('Solicitação');
    }
    const now = this.clock.now();
    request.cancel({ userId: actor.userId, areaIds: actor.areaIds }, comment?.trim() || null, now);
    await this.repository.save(request, now);
    await this.publisher.publish({ requestId, actorId: actor.userId, events: request.pullEvents() });
  }
}

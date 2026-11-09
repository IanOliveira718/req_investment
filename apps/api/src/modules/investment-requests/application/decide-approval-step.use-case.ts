import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { DecideStepRequest } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { Clock } from '../../../shared/domain/clock';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { InvestmentRequestRepository, ReferenceData } from '../domain/investment-request.ports';
import { RequestEventPublisher } from './request-event-publisher';

/** Aprovação/rejeição de uma etapa (Controladoria ou área validadora). */
@Injectable()
export class DecideApprovalStepUseCase {
  private readonly logger = new Logger(DecideApprovalStepUseCase.name);

  constructor(
    private readonly repository: InvestmentRequestRepository,
    private readonly referenceData: ReferenceData,
    private readonly publisher: RequestEventPublisher,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(requestId: string, input: DecideStepRequest, actor: AuthUser): Promise<void> {
    const request = await this.repository.findById(requestId);
    if (!request) {
      throw new ResourceNotFoundError('Solicitação');
    }
    const now = this.clock.now();
    request.decide({
      actor: { userId: actor.userId, areaIds: actor.areaIds },
      areaId: input.areaId,
      decision: input.decision,
      comment: input.comment?.trim() || null,
      now,
      validatorAreas: await this.referenceData.validatorAreas(),
    });
    await this.repository.save(request, now);
    await this.publisher.publish({ requestId, actorId: actor.userId, events: request.pullEvents() });
    this.logger.log(
      { requestId, userId: actor.userId, areaId: input.areaId, decision: input.decision, status: request.status },
      'approval step decided',
    );
  }
}

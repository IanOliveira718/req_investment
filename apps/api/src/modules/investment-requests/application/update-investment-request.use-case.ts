import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { InvestmentRequestPayload } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { Clock } from '../../../shared/domain/clock';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { InvestmentRequestRepository, ReferenceData } from '../domain/investment-request.ports';
import { describeChanges, referencedIds } from './describe-changes';
import { toInvestmentDetails } from './details-mapper';
import { ReferenceValidator } from './reference-validator';
import { RequestEventPublisher } from './request-event-publisher';

/** Controladoria ajusta os dados antes de aprovar; cada mudança fica no histórico (antes → depois). */
@Injectable()
export class UpdateInvestmentRequestUseCase {
  constructor(
    private readonly repository: InvestmentRequestRepository,
    private readonly referenceData: ReferenceData,
    private readonly referenceValidator: ReferenceValidator,
    private readonly publisher: RequestEventPublisher,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(requestId: string, payload: InvestmentRequestPayload, actor: AuthUser): Promise<void> {
    const request = await this.repository.findById(requestId);
    if (!request) {
      throw new ResourceNotFoundError('Solicitação');
    }
    const details = toInvestmentDetails(payload);
    await this.referenceValidator.assertValid(details);
    const changes = request.updateDetails({ userId: actor.userId, areaIds: actor.areaIds }, details);
    if (changes.length === 0) {
      return;
    }
    await this.repository.save(request, this.clock.now());
    const names = await this.referenceData.names(referencedIds(changes));
    await this.publisher.publish({
      requestId,
      actorId: actor.userId,
      events: request.pullEvents(),
      describedChanges: describeChanges(changes, names),
    });
  }
}

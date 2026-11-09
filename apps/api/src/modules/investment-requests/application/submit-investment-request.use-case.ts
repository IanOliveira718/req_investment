import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { InvestmentRequestPayload } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { BusinessRuleViolationError } from '../../../shared/domain/domain-error';
import { InvestmentRequest } from '../domain/investment-request';
import { InvestmentRequestRepository, ReferenceData } from '../domain/investment-request.ports';
import { formatRequestCode } from '../domain/request-code';
import { toInvestmentDetails } from './details-mapper';
import { ReferenceValidator } from './reference-validator';
import { RequestEventPublisher } from './request-event-publisher';

@Injectable()
export class SubmitInvestmentRequestUseCase {
  private readonly logger = new Logger(SubmitInvestmentRequestUseCase.name);

  constructor(
    private readonly repository: InvestmentRequestRepository,
    private readonly referenceData: ReferenceData,
    private readonly referenceValidator: ReferenceValidator,
    private readonly publisher: RequestEventPublisher,
  ) {}

  @Transactional()
  async execute(payload: InvestmentRequestPayload, actor: AuthUser): Promise<{ id: string; code: string }> {
    const details = toInvestmentDetails(payload);
    await this.referenceValidator.assertValid(details);
    const controladoriaAreaId = await this.referenceData.controladoriaAreaId();
    if (!controladoriaAreaId) {
      throw new BusinessRuleViolationError(
        'controladoria-not-configured',
        'A Controladoria ainda não tem responsáveis cadastrados. Contate um administrador.',
      );
    }
    const request = InvestmentRequest.submit({ requesterId: actor.userId, details, controladoriaAreaId });
    const created = await this.repository.create(request);
    await this.publisher.publish({ requestId: created.id, actorId: actor.userId, events: request.pullEvents() });
    const code = formatRequestCode(created.seq, created.createdAt);
    this.logger.log({ requestId: created.id, userId: actor.userId }, 'investment request submitted');
    return { id: created.id, code };
  }
}

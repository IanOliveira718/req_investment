import { Injectable } from '@nestjs/common';
import type { InvestmentRequestDto, InvestmentRequestHistoryEntryDto } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { InvestmentRequestQueries } from './investment-request.queries';
import { canViewRequest, permissionsFor } from './request-access-policy';

const REQUEST_LABEL = 'Solicitação';

@Injectable()
export class GetInvestmentRequestUseCase {
  constructor(private readonly queries: InvestmentRequestQueries) {}

  async execute(requestId: string, user: AuthUser): Promise<InvestmentRequestDto> {
    const found = await this.queries.getDetail(requestId);
    // Sem acesso responde 404 (não revela a existência do recurso).
    if (!found || !canViewRequest(user, found.access)) {
      throw new ResourceNotFoundError(REQUEST_LABEL);
    }
    return { ...found.request, permissions: permissionsFor(user, found.access) };
  }
}

@Injectable()
export class GetInvestmentRequestHistoryUseCase {
  constructor(private readonly queries: InvestmentRequestQueries) {}

  async execute(requestId: string, user: AuthUser): Promise<InvestmentRequestHistoryEntryDto[]> {
    const found = await this.queries.getDetail(requestId);
    if (!found || !canViewRequest(user, found.access)) {
      throw new ResourceNotFoundError(REQUEST_LABEL);
    }
    return this.queries.history(requestId);
  }
}

import { Injectable } from '@nestjs/common';
import type {
  ApprovalInboxItemDto,
  CursorPage,
  InvestmentRequestSummaryDto,
  ListApprovalsQuery,
  ListInvestmentRequestsQuery,
} from '@reqinv/contracts';
import { AuthUser, isAdmin } from '../../../shared/application/auth-user';
import { AccessDeniedError } from '../../../shared/domain/domain-error';
import { InvestmentRequestQueries } from './investment-request.queries';

@Injectable()
export class ListInvestmentRequestsUseCase {
  constructor(private readonly queries: InvestmentRequestQueries) {}

  /** `mine`: criadas pelo usuário. `all`: todas (somente administradores). */
  execute(query: ListInvestmentRequestsQuery, user: AuthUser): Promise<CursorPage<InvestmentRequestSummaryDto>> {
    if (query.scope === 'all' && !isAdmin(user)) {
      throw new AccessDeniedError('Somente administradores podem ver todas as solicitações');
    }
    return this.queries.list(query, query.scope === 'mine' ? user.userId : null);
  }
}

@Injectable()
export class ListApprovalInboxUseCase {
  constructor(private readonly queries: InvestmentRequestQueries) {}

  execute(query: ListApprovalsQuery, user: AuthUser): Promise<CursorPage<ApprovalInboxItemDto>> {
    return this.queries.inbox(query, { userId: user.userId, areaIds: user.areaIds });
  }

  async pendingCount(user: AuthUser): Promise<{ count: number }> {
    return { count: await this.queries.pendingCount({ userId: user.userId, areaIds: user.areaIds }) };
  }
}

import { Injectable } from '@nestjs/common';
import type { CursorPage, DuplicateCheckRequest, DuplicateMatchDto, ListTopupsQuery, TopupStatus, TopupSummaryDto } from '@reqinv/contracts';
import { hasSystemRole, isAdmin, type AuthUser } from '../../../shared/application/auth-user';
import { isTopupStageMember, QUEUE_STATUSES_BY_ROLE } from './topup-access-policy';
import { TopupQueries } from './topup.queries';

const EMPTY_PAGE: CursorPage<TopupSummaryDto> = { data: [], meta: { hasMore: false, nextCursor: null } };

/** "Minhas solicitações", "Fila da minha área" e "Todas" (áreas do fluxo e administradores). */
@Injectable()
export class ListTopupsUseCase {
  constructor(private readonly queries: TopupQueries) {}

  execute(query: ListTopupsQuery, user: AuthUser): Promise<CursorPage<TopupSummaryDto>> {
    const page = { cursor: query.cursor, limit: query.limit };
    if (query.scope === 'mine') {
      return this.queries.list({ ...page, requesterId: user.userId, statuses: query.status ? [query.status] : undefined });
    }
    if (query.scope === 'queue') {
      const statuses = this.queueStatuses(user).filter((status) => !query.status || status === query.status);
      return statuses.length === 0
        ? Promise.resolve(EMPTY_PAGE)
        : this.queries.list({ ...page, statuses, excludeRequesterId: user.userId });
    }
    if (!isAdmin(user) && !isTopupStageMember(user)) {
      return this.queries.list({ ...page, requesterId: user.userId, statuses: query.status ? [query.status] : undefined });
    }
    return this.queries.list({ ...page, hideOthersDraftsOf: user.userId, statuses: query.status ? [query.status] : undefined });
  }

  /** Contador do menu: itens na fila das áreas do usuário. */
  async queueCount(user: AuthUser): Promise<{ count: number }> {
    const statuses = this.queueStatuses(user);
    if (statuses.length === 0) {
      return { count: 0 };
    }
    const page = await this.queries.list({ statuses, excludeRequesterId: user.userId, limit: 100 });
    return { count: page.data.length };
  }

  private queueStatuses(user: AuthUser): TopupStatus[] {
    return (Object.keys(QUEUE_STATUSES_BY_ROLE) as Array<keyof typeof QUEUE_STATUSES_BY_ROLE>)
      .filter((role) => hasSystemRole(user, role))
      .flatMap((role) => QUEUE_STATUSES_BY_ROLE[role]);
  }
}

/** Alerta de nota duplicada (mesmo CNPJ + número + série, ou mesma chave) em outras solicitações. */
@Injectable()
export class CheckDuplicateNotesUseCase {
  constructor(private readonly queries: TopupQueries) {}

  execute(request: DuplicateCheckRequest): Promise<DuplicateMatchDto[]> {
    return this.queries.findDuplicates(request.notes, request.topupId);
  }
}

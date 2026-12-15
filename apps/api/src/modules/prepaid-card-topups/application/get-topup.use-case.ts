import { Injectable } from '@nestjs/common';
import type { TopupDto, TopupHistoryEntryDto } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { canViewTopup, topupPermissions } from './topup-access-policy';
import { TOPUP_LABEL } from './topup-store';
import { TopupQueries } from './topup.queries';

/** Detalhe e histórico (LOG): verificação de propriedade/participação em toda leitura (BOLA/IDOR). */
@Injectable()
export class GetTopupUseCase {
  constructor(private readonly queries: TopupQueries) {}

  async execute(id: string, user: AuthUser): Promise<TopupDto> {
    const detail = await this.queries.detail(id);
    // 404 também quando não pode ver: não revela a existência da solicitação.
    if (!detail || !canViewTopup({ requesterId: detail.requester.id, status: detail.status }, user)) {
      throw new ResourceNotFoundError(TOPUP_LABEL);
    }
    const permissions = topupPermissions({ requesterId: detail.requester.id, status: detail.status }, user, detail.message?.status ?? null);
    // Minimização (LGPD): o e-mail do solicitante só vai para quem monta a mensagem de recarga.
    const canSeeRequesterEmail = permissions.canTopup || permissions.canManageMessage;
    return { ...detail, requesterEmail: canSeeRequesterEmail ? detail.requesterEmail : null, permissions };
  }

  async history(id: string, user: AuthUser): Promise<TopupHistoryEntryDto[]> {
    const access = await this.queries.access(id);
    if (!access || !canViewTopup(access, user)) {
      throw new ResourceNotFoundError(TOPUP_LABEL);
    }
    return this.queries.history(id);
  }
}

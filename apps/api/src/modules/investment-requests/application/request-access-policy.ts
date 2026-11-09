import type { InvestmentRequestPermissions } from '@reqinv/contracts';
import { AuthUser, isAdmin } from '../../../shared/application/auth-user';
import type { RequestAccessInfo } from './investment-request.queries';

/**
 * Verificação de propriedade/participação (BOLA/IDOR): pode ver quem criou, admins,
 * a Controladoria e os responsáveis das áreas com etapa na solicitação.
 */
export function canViewRequest(user: AuthUser, access: RequestAccessInfo): boolean {
  return (
    access.requesterId === user.userId ||
    isAdmin(user) ||
    user.isControladoria ||
    access.steps.some((step) => user.areaIds.includes(step.areaId))
  );
}

/** Ações disponíveis para o usuário (UX); o domínio revalida cada regra na execução. */
export function permissionsFor(user: AuthUser, access: RequestAccessInfo): InvestmentRequestPermissions {
  const isRequester = access.requesterId === user.userId;
  const activeStage =
    access.status === 'PENDING_CONTROLADORIA' ? 'CONTROLADORIA' : access.status === 'PENDING_AREAS' ? 'AREA' : null;
  const decidableAreaIds = isRequester
    ? []
    : access.steps
        .filter((step) => step.stage === activeStage && step.status === 'PENDING' && user.areaIds.includes(step.areaId))
        .map((step) => step.areaId);
  const controladoriaStep = access.steps.find((step) => step.stage === 'CONTROLADORIA');
  return {
    canEdit:
      access.status === 'PENDING_CONTROLADORIA' &&
      !!controladoriaStep &&
      user.areaIds.includes(controladoriaStep.areaId),
    canCancel: isRequester && access.status === 'PENDING_CONTROLADORIA',
    decidableAreaIds,
  };
}

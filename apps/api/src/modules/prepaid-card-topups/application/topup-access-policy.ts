import type { ScheduledMessageStatus, SystemAreaKey, TopupPermissions, TopupStatus } from '@reqinv/contracts';
import { hasSystemRole, isAdmin, type AuthUser } from '../../../shared/application/auth-user';

export interface TopupAccess {
  requesterId: string;
  status: TopupStatus;
}

const STAGE_ROLES: readonly SystemAreaKey[] = ['CONTABIL', 'FISCAL', 'FINANCEIRO'];
const EDITABLE: readonly TopupStatus[] = ['DRAFT', 'RETURNED'];
const ADMIN_CANCELABLE: readonly TopupStatus[] = ['DRAFT', 'PENDING_ACCOUNTING', 'PENDING_FISCAL', 'RETURNED', 'PENDING_TOPUP'];
const MESSAGE_MANAGEABLE: readonly ScheduledMessageStatus[] = ['SCHEDULED', 'FAILED', 'CANCELED'];

/** Status que formam a fila de cada área. */
export const QUEUE_STATUSES_BY_ROLE: Record<'CONTABIL' | 'FISCAL' | 'FINANCEIRO', TopupStatus[]> = {
  CONTABIL: ['PENDING_ACCOUNTING'],
  FISCAL: ['PENDING_FISCAL'],
  FINANCEIRO: ['PENDING_TOPUP', 'TOPUP_SCHEDULED'],
};

export function isTopupStageMember(user: AuthUser): boolean {
  return STAGE_ROLES.some((role) => hasSystemRole(user, role));
}

/** Rascunho só é visto pelo solicitante; depois do envio, também pelas áreas do fluxo e pelo administrador. */
export function canViewTopup(access: TopupAccess, user: AuthUser): boolean {
  if (access.requesterId === user.userId) {
    return true;
  }
  if (access.status === 'DRAFT') {
    return false;
  }
  return isAdmin(user) || isTopupStageMember(user);
}

export function topupPermissions(
  access: TopupAccess,
  user: AuthUser,
  messageStatus: ScheduledMessageStatus | null,
): TopupPermissions {
  const isRequester = access.requesterId === user.userId;
  const isEditable = isRequester && EDITABLE.includes(access.status);
  const acts = (role: SystemAreaKey, status: TopupStatus) => !isRequester && hasSystemRole(user, role) && access.status === status;
  return {
    canEdit: isEditable,
    canSubmit: isEditable,
    canCancel: isEditable || (user.adminRole === 'EDITOR' && ADMIN_CANCELABLE.includes(access.status)),
    canAccount: acts('CONTABIL', 'PENDING_ACCOUNTING'),
    canFiscal: acts('FISCAL', 'PENDING_FISCAL'),
    canTopup: acts('FINANCEIRO', 'PENDING_TOPUP'),
    canManageMessage:
      acts('FINANCEIRO', 'TOPUP_SCHEDULED') && (messageStatus === null || MESSAGE_MANAGEABLE.includes(messageStatus)),
  };
}

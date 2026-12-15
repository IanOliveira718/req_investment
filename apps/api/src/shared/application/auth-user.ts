import type { AdminRole, SystemAreaKey } from '@reqinv/contracts';

/** Contexto do usuário autenticado, montado a partir da sessão (nunca do body/query). */
export interface AuthUser {
  userId: string;
  sessionId: string;
  name: string;
  /** Papel efetivo: VIEWER temporário expirado vira NONE. */
  adminRole: AdminRole;
  areaIds: string[];
  isControladoria: boolean;
  /** Áreas de sistema (perfis do portal) em que o usuário é membro ativo. */
  systemRoles: SystemAreaKey[];
}

export function hasSystemRole(user: AuthUser, role: SystemAreaKey): boolean {
  return user.systemRoles.includes(role);
}

export function isAdmin(user: AuthUser): boolean {
  return user.adminRole !== 'NONE';
}

export function canAdminEdit(user: AuthUser): boolean {
  return user.adminRole === 'EDITOR';
}

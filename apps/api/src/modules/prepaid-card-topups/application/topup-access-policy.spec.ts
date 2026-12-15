import type { AuthUser } from '../../../shared/application/auth-user';
import { canViewTopup, topupPermissions } from './topup-access-policy';

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    userId: 'user-1',
    sessionId: 'session-1',
    name: 'Usuário',
    adminRole: 'NONE',
    areaIds: [],
    isControladoria: false,
    systemRoles: [],
    ...overrides,
  };
}

describe('topup access policy', () => {
  it('deve mostrar o rascunho somente ao solicitante', () => {
    // Arrange
    const access = { requesterId: 'requester', status: 'DRAFT' as const };

    // Act / Assert
    expect(canViewTopup(access, user({ userId: 'requester' }))).toBe(true);
    expect(canViewTopup(access, user({ systemRoles: ['CONTABIL'] }))).toBe(false);
    expect(canViewTopup(access, user({ adminRole: 'EDITOR' }))).toBe(false);
  });

  it('deve mostrar a solicitação enviada às áreas do fluxo e ao administrador, mas não a terceiros', () => {
    // Arrange
    const access = { requesterId: 'requester', status: 'PENDING_FISCAL' as const };

    // Act / Assert
    expect(canViewTopup(access, user({ systemRoles: ['FINANCEIRO'] }))).toBe(true);
    expect(canViewTopup(access, user({ adminRole: 'VIEWER' }))).toBe(true);
    expect(canViewTopup(access, user({ systemRoles: ['CONTROLADORIA'] }))).toBe(false);
  });

  it('deve negar a etapa ao solicitante mesmo que ele seja da área responsável', () => {
    // Arrange
    const access = { requesterId: 'user-1', status: 'PENDING_ACCOUNTING' as const };

    // Act
    const permissions = topupPermissions(access, user({ systemRoles: ['CONTABIL'] }), null);

    // Assert
    expect(permissions.canAccount).toBe(false);
  });

  it('deve liberar a etapa à área responsável quando a solicitação está na fila dela', () => {
    // Arrange
    const access = { requesterId: 'requester', status: 'TOPUP_SCHEDULED' as const };

    // Act
    const permissions = topupPermissions(access, user({ systemRoles: ['FINANCEIRO'] }), 'SCHEDULED');

    // Assert
    expect(permissions).toMatchObject({ canManageMessage: true, canTopup: false, canEdit: false });
    expect(topupPermissions(access, user({ systemRoles: ['FINANCEIRO'] }), 'SENT').canManageMessage).toBe(false);
  });
});

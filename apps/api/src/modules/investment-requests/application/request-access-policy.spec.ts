import type { AuthUser } from '../../../shared/application/auth-user';
import type { RequestAccessInfo } from './investment-request.queries';
import { canViewRequest, permissionsFor } from './request-access-policy';

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    userId: 'u-1',
    sessionId: 's-1',
    name: 'Usuário',
    adminRole: 'NONE',
    areaIds: [],
    isControladoria: false,
    systemRoles: [],
    ...overrides,
  };
}

const ACCESS: RequestAccessInfo = {
  requesterId: 'u-requester',
  status: 'PENDING_AREAS',
  steps: [
    { areaId: 'controladoria', stage: 'CONTROLADORIA', status: 'APPROVED' },
    { areaId: 'ti', stage: 'AREA', status: 'PENDING' },
  ],
};

describe('request access policy', () => {
  it('deve negar acesso a usuário sem vínculo com a solicitação', () => {
    expect(canViewRequest(user(), ACCESS)).toBe(false);
  });

  it('deve permitir acesso ao responsável de área envolvida', () => {
    expect(canViewRequest(user({ areaIds: ['ti'] }), ACCESS)).toBe(true);
  });

  it('deve permitir acesso ao admin de visualização', () => {
    expect(canViewRequest(user({ adminRole: 'VIEWER' }), ACCESS)).toBe(true);
  });

  it('deve liberar decisão apenas nas etapas pendentes da fase atual', () => {
    const permissions = permissionsFor(user({ areaIds: ['ti', 'controladoria'] }), ACCESS);

    expect(permissions.decidableAreaIds).toEqual(['ti']);
    expect(permissions.canEdit).toBe(false);
  });

  it('não deve liberar decisão ao próprio solicitante', () => {
    const permissions = permissionsFor(user({ userId: 'u-requester', areaIds: ['ti'] }), ACCESS);

    expect(permissions.decidableAreaIds).toEqual([]);
  });
});

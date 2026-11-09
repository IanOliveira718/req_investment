import { BusinessRuleViolationError } from '../../../shared/domain/domain-error';
import { User, UserProps } from './user';

const NOW = new Date('2026-11-06T12:00:00Z');

function buildUser(overrides: Partial<UserProps> = {}): User {
  return User.restore({
    id: 'user-1',
    name: 'Maria Souza',
    email: 'maria@empresa.com.br',
    passwordHash: 'hash',
    adminRole: 'NONE',
    adminRoleExpiresAt: null,
    isActive: true,
    areaIds: [],
    ...overrides,
  });
}

describe('User', () => {
  it('deve rebaixar o admin de visualização temporário após a expiração', () => {
    // Arrange
    const user = buildUser({ adminRole: 'VIEWER', adminRoleExpiresAt: new Date('2026-11-05T00:00:00Z') });

    // Act
    const role = user.effectiveAdminRole(NOW);

    // Assert
    expect(role).toBe('NONE');
  });

  it('deve manter o admin de visualização definitivo', () => {
    const user = buildUser({ adminRole: 'VIEWER', adminRoleExpiresAt: null });

    expect(user.effectiveAdminRole(NOW)).toBe('VIEWER');
  });

  it('deve impedir expiração para admin de edição', () => {
    const user = buildUser();

    expect(() =>
      user.changeAccess(
        { name: 'Maria', adminRole: 'EDITOR', adminRoleExpiresAt: new Date('2027-01-01'), isActive: true, areaIds: [] },
        'admin-1',
        NOW,
      ),
    ).toThrow(BusinessRuleViolationError);
  });

  it('deve impedir que o admin remova o próprio acesso de edição', () => {
    const user = buildUser({ id: 'admin-1', adminRole: 'EDITOR' });

    expect(() =>
      user.changeAccess(
        { name: 'Maria', adminRole: 'VIEWER', adminRoleExpiresAt: null, isActive: true, areaIds: [] },
        'admin-1',
        NOW,
      ),
    ).toThrow('Você não pode remover o seu próprio acesso');
  });

  it('deve exigir data de expiração no futuro', () => {
    const user = buildUser();

    expect(() =>
      user.changeAccess(
        { name: 'Maria', adminRole: 'VIEWER', adminRoleExpiresAt: new Date('2026-01-01'), isActive: true, areaIds: [] },
        'admin-1',
        NOW,
      ),
    ).toThrow('futuro');
  });

  it('não deve autenticar usuário sem senha definida', () => {
    const user = buildUser({ passwordHash: null });

    expect(user.canAuthenticate()).toBe(false);
  });
});

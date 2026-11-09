import { ConfigService } from '@nestjs/config';
import { AccessTokenService } from '../../../shared/application/security-ports';
import { Clock } from '../../../shared/domain/clock';
import { InvalidSessionError } from '../domain/identity.errors';
import { SecureTokenGenerator, SessionRecord, SessionRepository, UserRepository } from '../domain/identity.ports';
import { User } from '../domain/user';
import { RefreshSessionUseCase } from './refresh-session.use-case';
import { SessionIssuer } from './session-issuer';

jest.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const NOW = new Date('2026-11-06T12:00:00Z');
const FUTURE = new Date('2026-11-10T12:00:00Z');

function session(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return { id: 'session-1', userId: 'user-1', familyId: 'family-1', expiresAt: FUTURE, rotatedAt: null, revokedAt: null, ...overrides };
}

function setup(found: SessionRecord | null) {
  const sessions: jest.Mocked<SessionRepository> = {
    create: jest.fn().mockResolvedValue(session({ id: 'session-2' })),
    findByRefreshTokenHash: jest.fn().mockResolvedValue(found),
    findById: jest.fn(),
    markRotated: jest.fn().mockResolvedValue(undefined),
    revokeFamily: jest.fn().mockResolvedValue(undefined),
    revokeAllForUser: jest.fn(),
  };
  const users: jest.Mocked<UserRepository> = {
    findById: jest.fn().mockResolvedValue(
      User.restore({
        id: 'user-1',
        name: 'Maria',
        email: 'maria@example.com',
        passwordHash: 'hash',
        adminRole: 'NONE',
        adminRoleExpiresAt: null,
        isActive: true,
        areaIds: [],
      }),
    ),
    findByEmail: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const tokens: jest.Mocked<SecureTokenGenerator> = {
    generate: jest.fn().mockReturnValue('new-refresh-token'),
    hash: jest.fn((value: string) => `hash(${value})`),
    newId: jest.fn().mockReturnValue('family-new'),
  };
  const accessTokens: jest.Mocked<AccessTokenService> = {
    issue: jest.fn().mockResolvedValue('access-token'),
    verify: jest.fn(),
  };
  const clock: jest.Mocked<Clock> = { now: jest.fn().mockReturnValue(NOW) };
  const config = { get: jest.fn().mockReturnValue(7) } as unknown as ConfigService<never, true>;
  const issuer = new SessionIssuer(sessions, tokens, accessTokens, clock, config);
  return { useCase: new RefreshSessionUseCase(sessions, users, tokens, issuer, clock), sessions };
}

describe('RefreshSessionUseCase', () => {
  it('deve rotacionar o refresh token mantendo a família da sessão', async () => {
    // Arrange
    const { useCase, sessions } = setup(session());

    // Act
    const issued = await useCase.execute('old-refresh-token');

    // Assert
    expect(sessions.markRotated).toHaveBeenCalledWith('session-1', NOW);
    expect(sessions.create).toHaveBeenCalledWith(expect.objectContaining({ familyId: 'family-1', refreshTokenHash: 'hash(new-refresh-token)' }));
    expect(issued).toEqual({ userId: 'user-1', sessionId: 'session-2', accessToken: 'access-token', refreshToken: 'new-refresh-token' });
  });

  it('deve revogar toda a família ao detectar reuso de token já rotacionado', async () => {
    const { useCase, sessions } = setup(session({ rotatedAt: NOW }));

    await expect(useCase.execute('stolen-token')).rejects.toBeInstanceOf(InvalidSessionError);
    expect(sessions.revokeFamily).toHaveBeenCalledWith('family-1', NOW);
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('deve rejeitar refresh token expirado', async () => {
    const { useCase } = setup(session({ expiresAt: new Date('2026-11-01T00:00:00Z') }));

    await expect(useCase.execute('expired')).rejects.toBeInstanceOf(InvalidSessionError);
  });
});

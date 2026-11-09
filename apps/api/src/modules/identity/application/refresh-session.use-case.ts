import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Clock } from '../../../shared/domain/clock';
import { InvalidSessionError } from '../domain/identity.errors';
import { SecureTokenGenerator, SessionRepository, UserRepository } from '../domain/identity.ports';
import { IssuedSession, SessionIssuer } from './session-issuer';

/**
 * Rotação do refresh token a cada uso. Reuso de um token já rotacionado indica roubo:
 * revoga a família inteira de sessões.
 */
@Injectable()
export class RefreshSessionUseCase {
  private readonly logger = new Logger(RefreshSessionUseCase.name);

  constructor(
    private readonly sessions: SessionRepository,
    private readonly users: UserRepository,
    private readonly tokens: SecureTokenGenerator,
    private readonly sessionIssuer: SessionIssuer,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(refreshToken: string): Promise<IssuedSession> {
    const now = this.clock.now();
    const session = await this.sessions.findByRefreshTokenHash(this.tokens.hash(refreshToken));
    if (!session) {
      throw new InvalidSessionError();
    }
    if (session.rotatedAt || session.revokedAt) {
      if (!session.revokedAt) {
        this.logger.warn({ userId: session.userId, familyId: session.familyId }, 'refresh token reuse detected');
      }
      await this.sessions.revokeFamily(session.familyId, now);
      throw new InvalidSessionError();
    }
    if (session.expiresAt.getTime() <= now.getTime()) {
      throw new InvalidSessionError();
    }
    const user = await this.users.findById(session.userId);
    if (!user?.canAuthenticate()) {
      await this.sessions.revokeFamily(session.familyId, now);
      throw new InvalidSessionError();
    }
    await this.sessions.markRotated(session.id, now);
    return this.sessionIssuer.issue(session.userId, session.familyId);
  }
}

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '../../../config/env';
import { Clock } from '../../../shared/domain/clock';
import { AccessTokenService } from '../../../shared/application/security-ports';
import { SecureTokenGenerator, SessionRepository } from '../domain/identity.ports';

const MS_PER_DAY = 86_400_000;

export interface IssuedSession {
  userId: string;
  sessionId: string;
  accessToken: string;
  refreshToken: string;
}

/** Cria sessão persistida (hash do refresh token) e emite o par de tokens. */
@Injectable()
export class SessionIssuer {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly tokens: SecureTokenGenerator,
    private readonly accessTokens: AccessTokenService,
    private readonly clock: Clock,
    private readonly config: ConfigService<ApiEnv, true>,
  ) {}

  async issue(userId: string, familyId: string = this.tokens.newId()): Promise<IssuedSession> {
    const refreshToken = this.tokens.generate();
    const refreshDays = this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    const session = await this.sessions.create({
      userId,
      familyId,
      refreshTokenHash: this.tokens.hash(refreshToken),
      expiresAt: new Date(this.clock.now().getTime() + refreshDays * MS_PER_DAY),
    });
    const accessToken = await this.accessTokens.issue({ userId, sessionId: session.id });
    return { userId, sessionId: session.id, accessToken, refreshToken };
  }
}

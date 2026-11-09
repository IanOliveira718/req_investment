import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { ApiEnv } from '../../../config/env';
import { AccessTokenClaims, AccessTokenService } from '../../../shared/application/security-ports';
import { BreachedPasswordChecker, PasswordHasher, SecureTokenGenerator } from '../domain/identity.ports';

const TOKEN_BYTES = 32;
const PWNED_RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const PWNED_TIMEOUT_MS = 3_000;
const SHA1_PREFIX_LENGTH = 5;
// Parâmetros Argon2id (OWASP: m=19 MiB, t=2, p=1 como mínimo).
const ARGON2_OPTIONS: argon2.HashOptions = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

@Injectable()
export class Argon2PasswordHasher extends PasswordHasher {
  private dummyHash: Promise<string> | null = null;

  hash(password: string): Promise<string> {
    return argon2.hash(password, ARGON2_OPTIONS);
  }

  verify(hash: string, password: string): Promise<boolean> {
    return argon2.verify(hash, password);
  }

  async verifyDummy(password: string): Promise<void> {
    this.dummyHash ??= argon2.hash(randomBytes(TOKEN_BYTES).toString('hex'), ARGON2_OPTIONS);
    await argon2.verify(await this.dummyHash, password);
  }
}

/** Pwned Passwords via k-anonymity: só os 5 primeiros caracteres do SHA-1 saem do servidor. */
@Injectable()
export class PwnedPasswordsChecker extends BreachedPasswordChecker {
  private readonly logger = new Logger(PwnedPasswordsChecker.name);

  async isBreached(password: string): Promise<boolean> {
    const sha1 = createHash('sha1').update(password).digest('hex').toUpperCase();
    const prefix = sha1.slice(0, SHA1_PREFIX_LENGTH);
    const suffix = sha1.slice(SHA1_PREFIX_LENGTH);
    try {
      const response = await fetch(`${PWNED_RANGE_URL}${prefix}`, {
        headers: { 'Add-Padding': 'true' },
        signal: AbortSignal.timeout(PWNED_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn({ status: response.status }, 'pwned passwords lookup failed');
        return false;
      }
      const body = await response.text();
      return body.split('\n').some((line) => {
        const [hashSuffix, count] = line.trim().split(':');
        return hashSuffix === suffix && Number(count) > 0;
      });
    } catch (error) {
      // Indisponibilidade do serviço externo não bloqueia a troca de senha.
      this.logger.warn({ err: error }, 'pwned passwords lookup unavailable');
      return false;
    }
  }
}

/** Mock (PWNED_PASSWORDS_ENABLED=false): não consulta a API externa. */
@Injectable()
export class DisabledBreachedPasswordChecker extends BreachedPasswordChecker {
  async isBreached(): Promise<boolean> {
    return false;
  }
}

@Injectable()
export class NodeSecureTokenGenerator extends SecureTokenGenerator {
  generate(): string {
    return randomBytes(TOKEN_BYTES).toString('base64url');
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  newId(): string {
    return randomUUID();
  }
}

@Injectable()
export class JwtAccessTokenService extends AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<ApiEnv, true>,
  ) {
    super();
  }

  issue(claims: AccessTokenClaims): Promise<string> {
    return this.jwt.signAsync(
      { sid: claims.sessionId },
      {
        subject: claims.userId,
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: `${this.config.get('ACCESS_TOKEN_TTL_MINUTES', { infer: true })}m`,
        algorithm: 'HS256',
      },
    );
  }

  async verify(token: string): Promise<AccessTokenClaims | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string; sid?: string }>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        algorithms: ['HS256'],
      });
      if (!payload.sub || !payload.sid) {
        return null;
      }
      return { userId: payload.sub, sessionId: payload.sid };
    } catch {
      return null;
    }
  }
}

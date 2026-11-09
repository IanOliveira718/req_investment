import type { AdminRole } from '@reqinv/contracts';
import type { User } from './user';

export interface NewUserData {
  name: string;
  email: string;
  adminRole: AdminRole;
  adminRoleExpiresAt: Date | null;
  areaIds: string[];
}

export abstract class UserRepository {
  abstract findById(id: string): Promise<User | null>;
  abstract findByEmail(email: string): Promise<User | null>;
  abstract create(data: NewUserData): Promise<User>;
  abstract save(user: User): Promise<void>;
}

export interface SessionRecord {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
}

export abstract class SessionRepository {
  abstract create(data: {
    userId: string;
    familyId: string;
    refreshTokenHash: string;
    expiresAt: Date;
  }): Promise<SessionRecord>;
  abstract findByRefreshTokenHash(hash: string): Promise<SessionRecord | null>;
  abstract findById(id: string): Promise<SessionRecord | null>;
  abstract markRotated(id: string, at: Date): Promise<void>;
  abstract revokeFamily(familyId: string, at: Date): Promise<void>;
  abstract revokeAllForUser(userId: string, at: Date, exceptSessionId?: string): Promise<void>;
}

export type PasswordTokenPurpose = 'INVITE' | 'PASSWORD_RESET';

export abstract class UserTokenRepository {
  /** Consome o token (uso único) se válido; retorna o userId. */
  abstract consume(tokenHash: string, now: Date): Promise<{ userId: string } | null>;
}

export abstract class PasswordHasher {
  abstract hash(password: string): Promise<string>;
  abstract verify(hash: string, password: string): Promise<boolean>;
  /** Executa uma verificação "falsa" para igualar o tempo de resposta quando o usuário não existe. */
  abstract verifyDummy(password: string): Promise<void>;
}

/** Checagem de senhas vazadas (Pwned Passwords, k-anonymity). Mock quando desligado. */
export abstract class BreachedPasswordChecker {
  abstract isBreached(password: string): Promise<boolean>;
}

/** Consulta de áreas usada para validar e rotular vínculos de usuários. */
export abstract class AreaDirectory {
  abstract findNames(areaIds: readonly string[]): Promise<Map<string, string>>;
}

export abstract class SecureTokenGenerator {
  abstract generate(): string;
  abstract hash(token: string): string;
  abstract newId(): string;
}

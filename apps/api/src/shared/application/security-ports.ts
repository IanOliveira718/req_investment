import type { AuthUser } from './auth-user';

export interface AccessTokenClaims {
  userId: string;
  sessionId: string;
}

/** Emite e verifica o access token (JWT curto em cookie HttpOnly). */
export abstract class AccessTokenService {
  abstract issue(claims: AccessTokenClaims): Promise<string>;
  /** Retorna null quando o token é inválido ou expirou. */
  abstract verify(token: string): Promise<AccessTokenClaims | null>;
}

/** Monta o contexto do usuário a partir da sessão; null se sessão revogada/expirada ou usuário inativo. */
export abstract class AuthContextLoader {
  abstract load(claims: AccessTokenClaims): Promise<AuthUser | null>;
}

/** Verificação anti-bot (Turnstile). Implementação mock quando TURNSTILE_ENABLED=false. */
export abstract class HumanVerifier {
  abstract verify(input: { token: string | undefined; expectedAction: string; remoteIp: string | null }): Promise<boolean>;
}

import type { AuthUser } from '../shared/application/auth-user';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
      /** Identificador de sessão usado para vincular o token CSRF. */
      csrfSessionId?: string;
      /** IP do cliente resolvido conforme TRUST_CLOUDFLARE_IP_HEADER. */
      clientIp?: string | null;
    }
  }
}

export {};

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { doubleCsrf, DoubleCsrfUtilities } from 'csrf-csrf';
import type { Request, Response } from 'express';
import type { ApiEnv } from '../../config/env';
import { XSRF_COOKIE, XSRF_HEADER } from './cookies';

const CSRF_HASH_COOKIE = '__Host-reqinv_csrf';

/**
 * Double-submit CSRF (csrf-csrf) vinculado à sessão.
 * O hash fica em cookie HttpOnly; o token vai em cookie legível (XSRF-TOKEN) que o Angular
 * reenvia no header X-XSRF-TOKEN.
 */
@Injectable()
export class CsrfProtection {
  private readonly utilities: DoubleCsrfUtilities;

  constructor(config: ConfigService<ApiEnv, true>) {
    const secret = config.get('CSRF_SECRET', { infer: true });
    this.utilities = doubleCsrf({
      getSecret: () => secret,
      getSessionIdentifier: (req) => req.csrfSessionId ?? '',
      cookieName: CSRF_HASH_COOKIE,
      cookieOptions: { sameSite: 'strict', secure: true, httpOnly: true, path: '/' },
      getCsrfTokenFromRequest: (req) => {
        const header = req.headers[XSRF_HEADER];
        return typeof header === 'string' ? header : null;
      },
    });
  }

  /** Gera (ou renova) o token para a sessão e o expõe no cookie XSRF-TOKEN. */
  issue(request: Request, response: Response, sessionId: string): void {
    request.csrfSessionId = sessionId;
    const token = this.utilities.generateCsrfToken(request, response, { overwrite: true });
    response.cookie(XSRF_COOKIE, token, { secure: true, sameSite: 'strict', path: '/' });
  }

  isValid(request: Request): boolean {
    return this.utilities.validateRequest(request);
  }
}

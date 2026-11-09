import type { CookieOptions, Response } from 'express';

/** Access token: cookie `__Host-` (Secure, Path=/, sem Domain), HttpOnly, SameSite=Strict. */
export const ACCESS_TOKEN_COOKIE = '__Host-reqinv_at';
/** Refresh token: cookie `__Secure-` restrito à rota de refresh. */
export const REFRESH_TOKEN_COOKIE = '__Secure-reqinv_rt';
export const REFRESH_TOKEN_PATH = '/api/v1/auth/refresh';
/** Cookie legível pelo Angular (withXsrfConfiguration) com o token CSRF. */
export const XSRF_COOKIE = 'XSRF-TOKEN';
export const XSRF_HEADER = 'x-xsrf-token';

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

const baseCookie: CookieOptions = { httpOnly: true, secure: true, sameSite: 'strict' };

export function setSessionCookies(
  response: Response,
  tokens: { accessToken: string; refreshToken: string },
  ttl: { accessMinutes: number; refreshDays: number },
): void {
  response.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
    ...baseCookie,
    path: '/',
    maxAge: ttl.accessMinutes * MS_PER_MINUTE,
  });
  response.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
    ...baseCookie,
    path: REFRESH_TOKEN_PATH,
    maxAge: ttl.refreshDays * MS_PER_DAY,
  });
}

export function clearSessionCookies(response: Response): void {
  response.clearCookie(ACCESS_TOKEN_COOKIE, { ...baseCookie, path: '/' });
  response.clearCookie(REFRESH_TOKEN_COOKIE, { ...baseCookie, path: REFRESH_TOKEN_PATH });
  response.clearCookie(XSRF_COOKIE, { secure: true, sameSite: 'strict', path: '/' });
}

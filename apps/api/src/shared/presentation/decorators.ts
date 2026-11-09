import { createParamDecorator, ExecutionContext, SetMetadata, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser } from '../application/auth-user';

export const IS_PUBLIC_KEY = 'isPublic';
export const ADMIN_ACCESS_KEY = 'adminAccess';
export const TURNSTILE_ACTION_KEY = 'turnstileAction';

/** Rota acessível sem autenticação (o padrão é exigir sessão). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export type AdminAccessLevel = 'read' | 'write';
/** Exige perfil administrativo: `read` aceita EDITOR e VIEWER; `write` somente EDITOR. */
export const AdminAccess = (level: AdminAccessLevel) => SetMetadata(ADMIN_ACCESS_KEY, level);

/** Ação esperada no token do Turnstile (conferida no siteverify). */
export const TurnstileAction = (action: string) => SetMetadata(TURNSTILE_ACTION_KEY, action);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest<Request>();
  if (!request.authUser) {
    throw new UnauthorizedException();
  }
  return request.authUser;
});

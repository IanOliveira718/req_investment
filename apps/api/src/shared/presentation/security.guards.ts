import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import type { ApiEnv } from '../../config/env';
import { canAdminEdit, isAdmin } from '../application/auth-user';
import { AccessTokenService, AuthContextLoader, HumanVerifier } from '../application/security-ports';
import { resolveClientIp } from './client-ip';
import { ACCESS_TOKEN_COOKIE } from './cookies';
import { CsrfProtection } from './csrf';
import {
  ADMIN_ACCESS_KEY,
  AdminAccessLevel,
  IS_PUBLIC_KEY,
  TURNSTILE_ACTION_KEY,
} from './decorators';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isPublicRoute(reflector: Reflector, context: ExecutionContext): boolean {
  return (
    reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) === true
  );
}

/** Rate limit por IP. `clientIp` é resolvido no middleware do CLS (CF-Connecting-IP só se confiável). */
@Injectable()
export class IpThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const clientIp = (req as unknown as Request).clientIp;
    return `ip:${clientIp ?? 'unknown'}`;
  }
}

/** Rate limit por conta (e-mail informado), complementar ao limite por IP em login e recuperação. */
@Injectable()
export class AccountThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const body = req['body'];
    const email =
      typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : 'unknown';
    return `account:${email}`;
  }
}

/** Métodos mutáveis exigem header Origin de uma origem conhecida (defesa CSRF adicional). */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowedOrigins: Set<string>;

  constructor(config: ConfigService<ApiEnv, true>) {
    this.allowedOrigins = new Set(config.get('APP_ORIGINS', { infer: true }));
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!MUTATING_METHODS.has(request.method)) {
      return true;
    }
    const origin = request.headers.origin;
    if (!origin || !this.allowedOrigins.has(origin)) {
      throw new ForbiddenException('Origem da requisição não permitida');
    }
    return true;
  }
}

/** Seguro por padrão: toda rota exige sessão, exceto as marcadas com @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokenService,
    private readonly contextLoader: AuthContextLoader,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (isPublicRoute(this.reflector, context)) {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    const token: unknown = request.cookies?.[ACCESS_TOKEN_COOKIE];
    if (typeof token !== 'string' || token.length === 0) {
      throw new UnauthorizedException('Sessão expirada');
    }
    const claims = await this.tokens.verify(token);
    if (!claims) {
      throw new UnauthorizedException('Sessão expirada');
    }
    const authUser = await this.contextLoader.load(claims);
    if (!authUser) {
      throw new UnauthorizedException('Sessão expirada');
    }
    request.authUser = authUser;
    request.csrfSessionId = authUser.sessionId;
    return true;
  }
}

/** Double-submit CSRF em métodos mutáveis de rotas autenticadas. */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly csrf: CsrfProtection,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!MUTATING_METHODS.has(request.method) || isPublicRoute(this.reflector, context)) {
      return true;
    }
    if (!this.csrf.isValid(request)) {
      throw new ForbiddenException('Sessão de segurança expirada. Recarregue a página.');
    }
    return true;
  }
}

/** RBAC administrativo (UX no front; a autorização real é aqui). */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const level = this.reflector.getAllAndOverride<AdminAccessLevel | undefined>(ADMIN_ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!level) {
      return true;
    }
    const user = context.switchToHttp().getRequest<Request>().authUser;
    const isAllowed = !!user && (level === 'write' ? canAdminEdit(user) : isAdmin(user));
    if (!isAllowed) {
      throw new ForbiddenException('Acesso restrito a administradores');
    }
    return true;
  }
}

/** Valida o token Turnstile no backend (siteverify). Sem isso, o widget seria decorativo. */
@Injectable()
export class TurnstileGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: HumanVerifier,
    private readonly config: ConfigService<ApiEnv, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const expectedAction =
      this.reflector.get<string | undefined>(TURNSTILE_ACTION_KEY, context.getHandler()) ?? 'default';
    const request = context.switchToHttp().getRequest<Request>();
    const body: unknown = request.body;
    const token =
      typeof body === 'object' && body !== null && 'turnstileToken' in body && typeof body.turnstileToken === 'string'
        ? body.turnstileToken
        : undefined;
    const isHuman = await this.verifier.verify({
      token,
      expectedAction,
      remoteIp: resolveClientIp(request, this.config.get('TRUST_CLOUDFLARE_IP_HEADER', { infer: true })),
    });
    if (!isHuman) {
      throw new ForbiddenException('Não foi possível validar a verificação de segurança. Tente novamente.');
    }
    return true;
  }
}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  ForgotPasswordRequest,
  forgotPasswordRequestSchema,
  LoginRequest,
  loginRequestSchema,
  MeResponse,
  PublicConfigResponse,
  ResetPasswordRequest,
  resetPasswordRequestSchema,
} from '@reqinv/contracts';
import type { ApiEnv } from '../../../config/env';
import type { AuthUser } from '../../../shared/application/auth-user';
import { Clock } from '../../../shared/domain/clock';
import { clearSessionCookies, REFRESH_TOKEN_COOKIE, setSessionCookies } from '../../../shared/presentation/cookies';
import { CsrfProtection } from '../../../shared/presentation/csrf';
import { CurrentUser, Public, TurnstileAction } from '../../../shared/presentation/decorators';
import { AccountThrottlerGuard, TurnstileGuard } from '../../../shared/presentation/security.guards';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe';
import { IdentityQueries } from '../application/identity.queries';
import { LoginUseCase } from '../application/login.use-case';
import { LogoutUseCase } from '../application/logout.use-case';
import { RefreshSessionUseCase } from '../application/refresh-session.use-case';
import { RequestPasswordResetUseCase } from '../application/request-password-reset.use-case';
import { ResetPasswordUseCase } from '../application/reset-password.use-case';
import type { IssuedSession } from '../application/session-issuer';
import { InvalidSessionError } from '../domain/identity.errors';

/** Limites mais rígidos para rotas sensíveis (por IP; o AccountThrottlerGuard limita por conta). */
const SENSITIVE_ROUTE_LIMIT = { default: { limit: 10, ttl: 60_000 } };
const logoutRequestSchema = z.strictObject({ allDevices: z.boolean().default(false) });

@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshUseCase: RefreshSessionUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly requestResetUseCase: RequestPasswordResetUseCase,
    private readonly resetPasswordUseCase: ResetPasswordUseCase,
    private readonly queries: IdentityQueries,
    private readonly csrf: CsrfProtection,
    private readonly config: ConfigService<ApiEnv, true>,
    private readonly clock: Clock,
  ) {}

  @Public()
  @Get('public-config')
  publicConfig(): PublicConfigResponse {
    const isEnabled = this.config.get('TURNSTILE_ENABLED', { infer: true });
    return {
      turnstile: {
        enabled: isEnabled,
        siteKey: isEnabled ? (this.config.get('TURNSTILE_SITE_KEY', { infer: true }) ?? null) : null,
      },
    };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle(SENSITIVE_ROUTE_LIMIT)
  @UseGuards(AccountThrottlerGuard, TurnstileGuard)
  @TurnstileAction('login')
  async login(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse> {
    const session = await this.loginUseCase.execute(body);
    this.startSession(request, response, session);
    return this.loadMe(session.userId);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(SENSITIVE_ROUTE_LIMIT)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    const refreshToken: unknown = request.cookies?.[REFRESH_TOKEN_COOKIE];
    if (typeof refreshToken !== 'string' || refreshToken.length === 0) {
      throw new InvalidSessionError();
    }
    try {
      const session = await this.refreshUseCase.execute(refreshToken);
      this.startSession(request, response, session);
    } catch (error) {
      clearSessionCookies(response);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Body(new ZodValidationPipe(logoutRequestSchema)) body: z.infer<typeof logoutRequestSchema>,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.logoutUseCase.execute({ sessionId: user.sessionId, userId: user.userId, allDevices: body.allDevices });
    clearSessionCookies(response);
  }

  @Get('me')
  async me(
    @CurrentUser() user: AuthUser,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeResponse> {
    // Renova o token CSRF (útil após recarregar a página).
    this.csrf.issue(request, response, user.sessionId);
    return this.loadMe(user.userId);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle(SENSITIVE_ROUTE_LIMIT)
  @UseGuards(AccountThrottlerGuard, TurnstileGuard)
  @TurnstileAction('forgot-password')
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordRequestSchema)) body: ForgotPasswordRequest,
  ): Promise<{ message: string }> {
    await this.requestResetUseCase.execute(body.email);
    return { message: 'Se o e-mail estiver cadastrado, você receberá as instruções.' };
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(SENSITIVE_ROUTE_LIMIT)
  @UseGuards(TurnstileGuard)
  @TurnstileAction('reset-password')
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordRequestSchema)) body: ResetPasswordRequest,
  ): Promise<void> {
    await this.resetPasswordUseCase.execute({ token: body.token, password: body.password });
  }

  private startSession(request: Request, response: Response, session: IssuedSession): void {
    setSessionCookies(response, session, {
      accessMinutes: this.config.get('ACCESS_TOKEN_TTL_MINUTES', { infer: true }),
      refreshDays: this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }),
    });
    this.csrf.issue(request, response, session.sessionId);
  }

  private async loadMe(userId: string): Promise<MeResponse> {
    const me = await this.queries.getMe(userId, this.clock.now());
    if (!me) {
      throw new NotFoundException();
    }
    return me;
  }
}

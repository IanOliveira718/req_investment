import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { ApiEnv } from '../../config/env';
import { AccessTokenService, AuthContextLoader } from '../../shared/application/security-ports';
import { ChangePasswordUseCase } from './application/change-password.use-case';
import { CreateUserUseCase } from './application/create-user.use-case';
import { IdentityQueries } from './application/identity.queries';
import { LoginUseCase } from './application/login.use-case';
import { LogoutUseCase } from './application/logout.use-case';
import { PasswordPolicy } from './application/password-policy';
import { RefreshSessionUseCase } from './application/refresh-session.use-case';
import { RequestPasswordResetUseCase } from './application/request-password-reset.use-case';
import { ResendInviteUseCase } from './application/resend-invite.use-case';
import { ResetPasswordUseCase } from './application/reset-password.use-case';
import { SessionIssuer } from './application/session-issuer';
import { UpdateProfileUseCase } from './application/update-profile.use-case';
import { UpdateUserUseCase } from './application/update-user.use-case';
import {
  AreaDirectory,
  BreachedPasswordChecker,
  PasswordHasher,
  SecureTokenGenerator,
  SessionRepository,
  UserRepository,
  UserTokenRepository,
} from './domain/identity.ports';
import { PrismaAuthContextLoader, PrismaIdentityQueries } from './infrastructure/prisma-identity.queries';
import {
  PrismaAreaDirectory,
  PrismaSessionRepository,
  PrismaUserRepository,
  PrismaUserTokenRepository,
} from './infrastructure/prisma-identity.repositories';
import {
  Argon2PasswordHasher,
  DisabledBreachedPasswordChecker,
  JwtAccessTokenService,
  NodeSecureTokenGenerator,
  PwnedPasswordsChecker,
} from './infrastructure/security.adapters';
import { AuthController } from './presentation/auth.controller';
import { ProfileController, UsersController } from './presentation/users.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController, UsersController, ProfileController],
  providers: [
    LoginUseCase,
    RefreshSessionUseCase,
    LogoutUseCase,
    RequestPasswordResetUseCase,
    ResetPasswordUseCase,
    ChangePasswordUseCase,
    UpdateProfileUseCase,
    CreateUserUseCase,
    UpdateUserUseCase,
    ResendInviteUseCase,
    SessionIssuer,
    PasswordPolicy,
    { provide: UserRepository, useClass: PrismaUserRepository },
    { provide: SessionRepository, useClass: PrismaSessionRepository },
    { provide: UserTokenRepository, useClass: PrismaUserTokenRepository },
    { provide: AreaDirectory, useClass: PrismaAreaDirectory },
    { provide: PasswordHasher, useClass: Argon2PasswordHasher },
    { provide: SecureTokenGenerator, useClass: NodeSecureTokenGenerator },
    { provide: AccessTokenService, useClass: JwtAccessTokenService },
    { provide: AuthContextLoader, useClass: PrismaAuthContextLoader },
    { provide: IdentityQueries, useClass: PrismaIdentityQueries },
    {
      provide: BreachedPasswordChecker,
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) =>
        config.get('PWNED_PASSWORDS_ENABLED', { infer: true })
          ? new PwnedPasswordsChecker()
          : new DisabledBreachedPasswordChecker(),
    },
  ],
  exports: [AccessTokenService, AuthContextLoader],
})
export class IdentityModule {}

import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { Clock } from '../../../shared/domain/clock';
import { InvalidPasswordTokenError } from '../domain/identity.errors';
import {
  SecureTokenGenerator,
  SessionRepository,
  UserRepository,
  UserTokenRepository,
} from '../domain/identity.ports';
import { USER_ENTITY } from './identity.events';
import { PasswordPolicy } from './password-policy';

/** Define a senha a partir de um link de convite ou recuperação (token de uso único). */
@Injectable()
export class ResetPasswordUseCase {
  private readonly logger = new Logger(ResetPasswordUseCase.name);

  constructor(
    private readonly userTokens: UserTokenRepository,
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly tokens: SecureTokenGenerator,
    private readonly passwordPolicy: PasswordPolicy,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(input: { token: string; password: string }): Promise<void> {
    const now = this.clock.now();
    const passwordHash = await this.passwordPolicy.hashNewPassword(input.password);
    const consumed = await this.userTokens.consume(this.tokens.hash(input.token), now);
    if (!consumed) {
      throw new InvalidPasswordTokenError();
    }
    const user = await this.users.findById(consumed.userId);
    if (!user?.isActive) {
      throw new InvalidPasswordTokenError();
    }
    user.setPasswordHash(passwordHash);
    await this.users.save(user);
    await this.sessions.revokeAllForUser(user.id, now);
    await this.audit.record({
      entityType: USER_ENTITY,
      entityId: user.id,
      action: 'user.password-reset',
      actorId: user.id,
      ipAddress: this.requestMetadata.ipAddress(),
    });
    this.logger.log({ userId: user.id }, 'password defined via token');
  }
}

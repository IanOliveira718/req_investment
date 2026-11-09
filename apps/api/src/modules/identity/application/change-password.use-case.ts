import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { Clock } from '../../../shared/domain/clock';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { InvalidCredentialsError } from '../domain/identity.errors';
import { PasswordHasher, SessionRepository, UserRepository } from '../domain/identity.ports';
import { USER_ENTITY } from './identity.events';
import { PasswordPolicy } from './password-policy';

@Injectable()
export class ChangePasswordUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly hasher: PasswordHasher,
    private readonly passwordPolicy: PasswordPolicy,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(input: {
    userId: string;
    sessionId: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<void> {
    const user = await this.users.findById(input.userId);
    if (!user) {
      throw new ResourceNotFoundError('Usuário');
    }
    const isCurrentValid =
      user.passwordHash !== null && (await this.hasher.verify(user.passwordHash, input.currentPassword));
    if (!isCurrentValid) {
      throw new InvalidCredentialsError();
    }
    user.setPasswordHash(await this.passwordPolicy.hashNewPassword(input.newPassword));
    await this.users.save(user);
    // Encerra as demais sessões; a atual continua ativa.
    await this.sessions.revokeAllForUser(user.id, this.clock.now(), input.sessionId);
    await this.audit.record({
      entityType: USER_ENTITY,
      entityId: user.id,
      action: 'user.password-changed',
      actorId: user.id,
      ipAddress: this.requestMetadata.ipAddress(),
    });
  }
}

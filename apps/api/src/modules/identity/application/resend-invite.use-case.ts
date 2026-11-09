import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { AuditTrail, Outbox, RequestMetadata } from '../../../shared/application/ports';
import { BusinessRuleViolationError, ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { UserRepository } from '../domain/identity.ports';
import { IdentityEvents, USER_ENTITY } from './identity.events';

@Injectable()
export class ResendInviteUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly outbox: Outbox,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  @Transactional()
  async execute(userId: string, actorId: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new ResourceNotFoundError('Usuário');
    }
    if (!user.isActive) {
      throw new BusinessRuleViolationError('inactive-user', 'Ative o usuário antes de reenviar o convite');
    }
    await this.outbox.add({
      type: IdentityEvents.PasswordSetupRequested,
      payload: { userId: user.id, purpose: user.passwordHash ? 'PASSWORD_RESET' : 'INVITE' },
    });
    await this.audit.record({
      entityType: USER_ENTITY,
      entityId: user.id,
      action: 'user.invite-resent',
      actorId,
      ipAddress: this.requestMetadata.ipAddress(),
    });
  }
}

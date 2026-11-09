import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Outbox } from '../../../shared/application/ports';
import { UserRepository } from '../domain/identity.ports';
import { User } from '../domain/user';
import { IdentityEvents } from './identity.events';

/**
 * Sempre responde da mesma forma (não permite enumerar e-mails).
 * O token é gerado pelo worker, para que o valor em claro nunca seja persistido.
 */
@Injectable()
export class RequestPasswordResetUseCase {
  private readonly logger = new Logger(RequestPasswordResetUseCase.name);

  constructor(
    private readonly users: UserRepository,
    private readonly outbox: Outbox,
  ) {}

  @Transactional()
  async execute(email: string): Promise<void> {
    const user = await this.users.findByEmail(User.normalizeEmail(email));
    if (!user?.isActive) {
      return;
    }
    await this.outbox.add({
      type: IdentityEvents.PasswordSetupRequested,
      payload: { userId: user.id, purpose: user.passwordHash ? 'PASSWORD_RESET' : 'INVITE' },
    });
    this.logger.log({ userId: user.id }, 'password reset requested');
  }
}

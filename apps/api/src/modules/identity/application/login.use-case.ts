import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { InvalidCredentialsError } from '../domain/identity.errors';
import { PasswordHasher, UserRepository } from '../domain/identity.ports';
import { User } from '../domain/user';
import { IssuedSession, SessionIssuer } from './session-issuer';

@Injectable()
export class LoginUseCase {
  private readonly logger = new Logger(LoginUseCase.name);

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessionIssuer: SessionIssuer,
  ) {}

  @Transactional()
  async execute(input: { email: string; password: string }): Promise<IssuedSession> {
    const user = await this.users.findByEmail(User.normalizeEmail(input.email));
    if (!user || !user.canAuthenticate() || user.passwordHash === null) {
      await this.hasher.verifyDummy(input.password);
      throw new InvalidCredentialsError();
    }
    const isPasswordValid = await this.hasher.verify(user.passwordHash, input.password);
    if (!isPasswordValid) {
      this.logger.warn({ userId: user.id }, 'login failed: invalid password');
      throw new InvalidCredentialsError();
    }
    const session = await this.sessionIssuer.issue(user.id);
    this.logger.log({ userId: user.id, sessionId: session.sessionId }, 'user logged in');
    return session;
  }
}

import { Injectable } from '@nestjs/common';
import { CompromisedPasswordError } from '../domain/identity.errors';
import { BreachedPasswordChecker, PasswordHasher } from '../domain/identity.ports';

/** Política de senha: tamanho validado no contrato; aqui checa vazamentos e gera o hash Argon2id. */
@Injectable()
export class PasswordPolicy {
  constructor(
    private readonly breachedChecker: BreachedPasswordChecker,
    private readonly hasher: PasswordHasher,
  ) {}

  async hashNewPassword(password: string): Promise<string> {
    if (await this.breachedChecker.isBreached(password)) {
      throw new CompromisedPasswordError();
    }
    return this.hasher.hash(password);
  }
}

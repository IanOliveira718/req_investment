import { DomainError } from '../../../shared/domain/domain-error';

/** Mensagem genérica para não permitir enumeração de usuários. */
export class InvalidCredentialsError extends DomainError {
  readonly kind = 'unauthorized';
  readonly code = 'invalid-credentials';

  constructor() {
    super('Credenciais inválidas');
  }
}

export class InvalidSessionError extends DomainError {
  readonly kind = 'unauthorized';
  readonly code = 'invalid-session';

  constructor() {
    super('Sessão expirada. Entre novamente.');
  }
}

export class InvalidPasswordTokenError extends DomainError {
  readonly kind = 'validation';
  readonly code = 'invalid-password-token';

  constructor() {
    super('Link inválido ou expirado. Solicite um novo.');
  }
}

export class CompromisedPasswordError extends DomainError {
  readonly kind = 'validation';
  readonly code = 'compromised-password';

  constructor() {
    super('Esta senha apareceu em vazamentos de dados. Escolha outra senha.');
  }
}

export class EmailAlreadyInUseError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'email-in-use';

  constructor() {
    super('Já existe um usuário com este e-mail');
  }
}

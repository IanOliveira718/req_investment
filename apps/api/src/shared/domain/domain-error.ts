/**
 * Erro base do domínio. Nunca carrega detalhes de infraestrutura.
 * O `kind` é mapeado para HTTP no ProblemDetailsFilter; a mensagem é segura para o usuário (PT-BR).
 */
export type DomainErrorKind =
  | 'validation'
  | 'not-found'
  | 'forbidden'
  | 'conflict'
  | 'unauthorized';

export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;
  abstract readonly code: string;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ResourceNotFoundError extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'resource-not-found';

  constructor(resourceLabel: string) {
    super(`${resourceLabel} não encontrado(a)`);
  }
}

export class AccessDeniedError extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'access-denied';

  constructor(message = 'Você não tem permissão para executar esta ação') {
    super(message);
  }
}

export class BusinessRuleViolationError extends DomainError {
  readonly kind = 'validation';

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ConflictError extends DomainError {
  readonly kind = 'conflict';

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

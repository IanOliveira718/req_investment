import { DomainError } from '../../../shared/domain/domain-error';

export class InvalidStatusTransitionError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'invalid-status-transition';

  constructor(message = 'A solicitação não está mais nesta etapa. Recarregue a página.') {
    super(message);
  }
}

export class SelfApprovalError extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'self-approval';

  constructor() {
    super('Você não pode decidir sobre uma solicitação criada por você');
  }
}

export class NotAnApproverError extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'not-an-approver';

  constructor() {
    super('Você não é responsável por esta etapa de aprovação');
  }
}

export class MissingValidatorAreaError extends DomainError {
  readonly kind = 'validation';
  readonly code = 'missing-validator-area';

  constructor(validationLabel: string) {
    super(
      `Nenhuma área ativa com responsáveis está vinculada à validação "${validationLabel}". ` +
        'Peça a um administrador para configurar a área antes de aprovar.',
    );
  }
}

export class ConcurrentModificationError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'concurrent-modification';

  constructor() {
    super('A solicitação foi alterada por outra pessoa. Recarregue a página e tente novamente.');
  }
}

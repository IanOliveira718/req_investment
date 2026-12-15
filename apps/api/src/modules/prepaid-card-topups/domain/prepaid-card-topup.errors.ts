import { DomainError } from '../../../shared/domain/domain-error';

export class TopupStatusError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'topup-invalid-status';

  constructor(message = 'A solicitação não está mais nesta etapa. Recarregue a página.') {
    super(message);
  }
}

export class TopupSelfApprovalError extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'self-approval';

  constructor() {
    super('Você não pode atuar em uma etapa de uma solicitação aberta por você');
  }
}

export class TopupValidationError extends DomainError {
  readonly kind = 'validation';

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class TopupConcurrentModificationError extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'concurrent-modification';

  constructor() {
    super('A solicitação foi alterada por outra pessoa. Recarregue a página e tente novamente.');
  }
}

import { DomainError } from '../../../shared/domain/domain-error';

export class InvalidAttachmentError extends DomainError {
  readonly kind = 'validation';

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

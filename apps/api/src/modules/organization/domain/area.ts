import type { ValidationKey } from '@reqinv/contracts';
import { BusinessRuleViolationError } from '../../../shared/domain/domain-error';

export interface AreaState {
  name: string;
  directorateId: string | null;
  validationKey: ValidationKey | null;
  memberIds: string[];
  isActive: boolean;
}

/**
 * Regras de área:
 * - Controladoria é área de sistema: não pode ser renomeada, desativada nem vinculada a uma validação.
 * - Toda área ativa precisa de ao menos um responsável (senão o fluxo de aprovação trava).
 */
export function assertValidAreaChange(
  next: AreaState,
  context: { isControladoria: boolean; currentName: string | null },
): void {
  if (context.isControladoria) {
    if (context.currentName !== null && next.name !== context.currentName) {
      throw new BusinessRuleViolationError('controladoria-rename', 'A Controladoria não pode ser renomeada');
    }
    if (!next.isActive) {
      throw new BusinessRuleViolationError('controladoria-inactive', 'A Controladoria não pode ser desativada');
    }
    if (next.validationKey !== null) {
      throw new BusinessRuleViolationError(
        'controladoria-validation',
        'A Controladoria não pode ser vinculada a uma validação',
      );
    }
  }
  if (next.isActive && new Set(next.memberIds).size === 0) {
    throw new BusinessRuleViolationError(
      'area-without-approvers',
      'Informe ao menos um responsável pela aprovação da área',
    );
  }
}

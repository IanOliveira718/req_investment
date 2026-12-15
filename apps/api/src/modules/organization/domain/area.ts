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
 * - Contábil, Fiscal e Financeiro também são áreas de sistema (fluxo de recarga de cartão), com as mesmas travas.
 * - Toda área ativa precisa de ao menos um responsável (senão o fluxo de aprovação trava).
 */
export function assertValidAreaChange(
  next: AreaState,
  context: { isControladoria: boolean; isSystemArea?: boolean; currentName: string | null },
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
  if (context.isSystemArea && !context.isControladoria) {
    if (context.currentName !== null && next.name !== context.currentName) {
      throw new BusinessRuleViolationError('system-area-rename', 'Áreas de sistema não podem ser renomeadas');
    }
    if (!next.isActive) {
      throw new BusinessRuleViolationError('system-area-inactive', 'Áreas de sistema não podem ser desativadas');
    }
    if (next.validationKey !== null) {
      throw new BusinessRuleViolationError(
        'system-area-validation',
        'Áreas de sistema não podem ser vinculadas a uma validação',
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

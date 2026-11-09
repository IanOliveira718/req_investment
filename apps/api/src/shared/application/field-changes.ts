import type { FieldChange } from '@reqinv/contracts';

/** Mantém apenas os campos cujo valor exibido mudou. */
export function onlyChanged(candidates: FieldChange[]): FieldChange[] {
  return candidates.filter((change) => change.before !== change.after);
}

export function formatActive(isActive: boolean): string {
  return isActive ? 'Ativo' : 'Inativo';
}

export function formatList(values: readonly string[]): string | null {
  if (values.length === 0) {
    return null;
  }
  return [...values].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ');
}

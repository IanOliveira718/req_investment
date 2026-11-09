import { Money } from '@reqinv/br-utils';
import { FieldChange, VALIDATION_LABELS } from '@reqinv/contracts';
import type { DetailChange, DetailField, InvestmentDetails } from '../domain/investment-details';

export const DETAIL_FIELD_LABELS: Record<DetailField, string> = {
  directorateId: 'Diretoria',
  areaId: 'Área',
  costCenterId: 'Centro de custo',
  isInBudget2026: 'Consta Orçamento 2026?',
  investmentCharacteristic: 'Característica do investimento',
  returnIndicators: 'Indicadores de retorno esperado',
  requiredValidations: 'Validações necessárias',
  isNewProject: 'Projeto novo?',
  projectName: 'Nome do projeto',
  accountingItem: 'Item contábil',
  assetDescription: 'Descrição do bem',
  items: 'Itens',
  projectEndEstimate: 'Estimativa fim do projeto',
  spendEstimate: 'Estimativa de gasto',
  justification: 'Justificativa',
  orders: 'Pedidos',
  observations: 'Observações',
  budgetedSpendEstimate: 'Estimativa de gasto orçamentário',
  currentSpendEstimate: 'Estimativa de gasto atual',
};

const NAME_FIELDS: ReadonlySet<DetailField> = new Set(['directorateId', 'areaId', 'costCenterId']);

function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

function formatValue(field: DetailField, value: InvestmentDetails[DetailField], names: Map<string, string>): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Money) {
    return value.formatBrl();
  }
  if (typeof value === 'boolean') {
    return value ? 'Sim' : 'Não';
  }
  if (NAME_FIELDS.has(field) && typeof value === 'string') {
    return names.get(value) ?? value;
  }
  if (field === 'projectEndEstimate' && typeof value === 'string') {
    return formatDate(value);
  }
  if (field === 'requiredValidations' && Array.isArray(value)) {
    const labels = (value as InvestmentDetails['requiredValidations']).map((key) => VALIDATION_LABELS[key]);
    return labels.length > 0 ? labels.join(', ') : 'Nenhuma';
  }
  if (field === 'items' && Array.isArray(value)) {
    return (value as InvestmentDetails['items']).map((item) => `${item.quantity} × ${item.description}`).join('; ') || null;
  }
  if (field === 'orders' && Array.isArray(value)) {
    return (value as InvestmentDetails['orders']).map((order) => `${order.description}: ${order.detail}`).join('; ') || null;
  }
  if (Array.isArray(value)) {
    return value.join(', ') || null;
  }
  return String(value);
}

/** Converte a diferença de domínio em mudanças legíveis (rótulos e valores em PT-BR). */
export function describeChanges(changes: DetailChange[], names: Map<string, string>): FieldChange[] {
  return changes.map((change) => ({
    field: change.field,
    label: DETAIL_FIELD_LABELS[change.field],
    before: formatValue(change.field, change.before, names),
    after: formatValue(change.field, change.after, names),
  }));
}

export function referencedIds(changes: DetailChange[]): {
  directorateIds: string[];
  areaIds: string[];
  costCenterIds: string[];
} {
  const collect = (field: DetailField) =>
    changes
      .filter((change) => change.field === field)
      .flatMap((change) => [change.before, change.after])
      .filter((value): value is string => typeof value === 'string');
  return {
    directorateIds: collect('directorateId'),
    areaIds: collect('areaId'),
    costCenterIds: collect('costCenterId'),
  };
}

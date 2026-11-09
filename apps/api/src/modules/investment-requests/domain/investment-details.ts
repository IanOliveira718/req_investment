import { Money } from '@reqinv/br-utils';
import type { ValidationKey } from '@reqinv/contracts';

export interface InvestmentItem {
  quantity: number;
  description: string;
}

export interface BudgetOrder {
  description: string;
  detail: string;
}

/** Conteúdo editável da solicitação (cabeçalho + descrição + estrutura condicional). */
export interface InvestmentDetails {
  directorateId: string;
  areaId: string;
  costCenterId: string;
  isInBudget2026: boolean;
  investmentCharacteristic: string;
  returnIndicators: string[];
  requiredValidations: ValidationKey[];
  isNewProject: boolean;
  projectName: string | null;
  accountingItem: string;
  assetDescription: string;
  // Consta orçamento = NÃO
  items: InvestmentItem[];
  projectEndEstimate: string | null;
  spendEstimate: Money | null;
  justification: string | null;
  // Consta orçamento = SIM
  orders: BudgetOrder[];
  observations: string | null;
  budgetedSpendEstimate: Money | null;
  currentSpendEstimate: Money | null;
}

export type DetailField = keyof InvestmentDetails;

export interface DetailChange {
  field: DetailField;
  before: InvestmentDetails[DetailField];
  after: InvestmentDetails[DetailField];
}

function normalizeForComparison(value: InvestmentDetails[DetailField]): unknown {
  if (value instanceof Money) {
    return value.toDecimalString();
  }
  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }
  return value;
}

const COMPARABLE_FIELDS: DetailField[] = [
  'directorateId',
  'areaId',
  'costCenterId',
  'isInBudget2026',
  'investmentCharacteristic',
  'returnIndicators',
  'requiredValidations',
  'isNewProject',
  'projectName',
  'accountingItem',
  'assetDescription',
  'items',
  'projectEndEstimate',
  'spendEstimate',
  'justification',
  'orders',
  'observations',
  'budgetedSpendEstimate',
  'currentSpendEstimate',
];

/** Diferença campo a campo entre duas versões (base do histórico de alterações). */
export function diffDetails(before: InvestmentDetails, after: InvestmentDetails): DetailChange[] {
  return COMPARABLE_FIELDS.filter(
    (field) => normalizeForComparison(before[field]) !== normalizeForComparison(after[field]),
  ).map((field) => ({ field, before: before[field], after: after[field] }));
}

/** Valor estimado exibido em listas: estimativa (NÃO) ou estimativa atual (SIM). */
export function estimatedAmount(details: InvestmentDetails): Money {
  return (details.isInBudget2026 ? details.currentSpendEstimate : details.spendEstimate) ?? Money.zero();
}

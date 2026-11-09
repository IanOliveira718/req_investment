import { Money } from '@reqinv/br-utils';
import {
  InvestmentRequestPayload,
  InvestmentValidations,
  VALIDATION_FIELD_TO_KEY,
  ValidationField,
  ValidationKey,
} from '@reqinv/contracts';
import type { InvestmentDetails } from '../domain/investment-details';

const VALIDATION_FIELDS = Object.keys(VALIDATION_FIELD_TO_KEY) as ValidationField[];

export function requiredValidationsFrom(validations: InvestmentValidations): ValidationKey[] {
  return VALIDATION_FIELDS.filter((field) => validations[field]).map((field) => VALIDATION_FIELD_TO_KEY[field]);
}

export function validationsFrom(requiredValidations: readonly ValidationKey[]): InvestmentValidations {
  const entries = VALIDATION_FIELDS.map((field) => [field, requiredValidations.includes(VALIDATION_FIELD_TO_KEY[field])]);
  return Object.fromEntries(entries) as InvestmentValidations;
}

/** Contrato HTTP → modelo de domínio. Campos da estrutura não selecionada ficam vazios. */
export function toInvestmentDetails(payload: InvestmentRequestPayload): InvestmentDetails {
  const common = {
    directorateId: payload.directorateId,
    areaId: payload.areaId,
    costCenterId: payload.costCenterId,
    isInBudget2026: payload.isInBudget2026,
    investmentCharacteristic: payload.investmentCharacteristic,
    returnIndicators: [...new Set(payload.returnIndicators)],
    requiredValidations: requiredValidationsFrom(payload.validations),
    isNewProject: payload.isNewProject,
    projectName: payload.projectName?.trim() || null,
    accountingItem: payload.accountingItem,
    assetDescription: payload.assetDescription,
  };
  if (payload.isInBudget2026) {
    return {
      ...common,
      items: [],
      projectEndEstimate: null,
      spendEstimate: null,
      justification: null,
      orders: payload.orders.map((order) => ({ description: order.description, detail: order.detail })),
      observations: payload.observations?.trim() || null,
      budgetedSpendEstimate: Money.fromDecimalString(payload.budgetedSpendEstimate),
      currentSpendEstimate: Money.fromDecimalString(payload.currentSpendEstimate),
    };
  }
  return {
    ...common,
    items: payload.items.map((item) => ({ quantity: item.quantity, description: item.description })),
    projectEndEstimate: payload.projectEndEstimate,
    spendEstimate: Money.fromDecimalString(payload.spendEstimate),
    justification: payload.justification,
    orders: [],
    observations: null,
    budgetedSpendEstimate: null,
    currentSpendEstimate: null,
  };
}

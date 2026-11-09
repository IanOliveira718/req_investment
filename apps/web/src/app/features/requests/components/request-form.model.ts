import type { InvestmentRequestDto, InvestmentRequestPayload } from '@reqinv/contracts';

export const MAX_LINES = 5;

/** Modelo do formulário: mantém as duas estruturas; o payload leva só a selecionada. */
export interface RequestFormModel {
  directorateId: string;
  areaId: string;
  costCenterId: string;
  isInBudget2026: boolean | null;
  investmentCharacteristic: string;
  returnIndicators: string[];
  validations: {
    regulatorios: boolean | null;
    diretoriaOperacoes: boolean | null;
    areaProjetos: boolean | null;
    seguranca: boolean | null;
    qualidade: boolean | null;
    ti: boolean | null;
  };
  isNewProject: boolean | null;
  projectName: string;
  accountingItem: string;
  assetDescription: string;
  items: Array<{ quantity: number | null; description: string }>;
  projectEndEstimate: string;
  spendEstimate: string;
  justification: string;
  orders: Array<{ description: string; detail: string }>;
  observations: string;
  budgetedSpendEstimate: string;
  currentSpendEstimate: string;
}

export function emptyItem(): RequestFormModel['items'][number] {
  return { quantity: 1, description: '' };
}

export function emptyOrder(): RequestFormModel['orders'][number] {
  return { description: '', detail: '' };
}

export function emptyRequestForm(): RequestFormModel {
  return {
    directorateId: '',
    areaId: '',
    costCenterId: '',
    isInBudget2026: null,
    investmentCharacteristic: '',
    returnIndicators: [],
    validations: {
      regulatorios: null,
      diretoriaOperacoes: null,
      areaProjetos: null,
      seguranca: null,
      qualidade: null,
      ti: null,
    },
    isNewProject: null,
    projectName: '',
    accountingItem: '',
    assetDescription: '',
    items: [emptyItem()],
    projectEndEstimate: '',
    spendEstimate: '',
    justification: '',
    orders: [emptyOrder()],
    observations: '',
    budgetedSpendEstimate: '',
    currentSpendEstimate: '',
  };
}

export function formFromRequest(dto: InvestmentRequestDto): RequestFormModel {
  return {
    directorateId: dto.directorate.id,
    areaId: dto.area.id,
    costCenterId: dto.costCenter.id,
    isInBudget2026: dto.isInBudget2026,
    investmentCharacteristic: dto.investmentCharacteristic,
    returnIndicators: [...dto.returnIndicators],
    validations: { ...dto.validations },
    isNewProject: dto.isNewProject,
    projectName: dto.projectName ?? '',
    accountingItem: dto.accountingItem,
    assetDescription: dto.assetDescription,
    items: dto.items.length > 0 ? dto.items.map((item) => ({ ...item })) : [emptyItem()],
    projectEndEstimate: dto.projectEndEstimate ?? '',
    spendEstimate: dto.spendEstimate ?? '',
    justification: dto.justification ?? '',
    orders: dto.orders.length > 0 ? dto.orders.map((order) => ({ ...order })) : [emptyOrder()],
    observations: dto.observations ?? '',
    budgetedSpendEstimate: dto.budgetedSpendEstimate ?? '',
    currentSpendEstimate: dto.currentSpendEstimate ?? '',
  };
}

const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

/**
 * Monta o payload do contrato a partir de um modelo já validado no formulário.
 * O backend revalida tudo com o mesmo schema.
 */
export function toPayload(model: RequestFormModel): InvestmentRequestPayload {
  const validations = {
    regulatorios: model.validations.regulatorios === true,
    diretoriaOperacoes: model.validations.diretoriaOperacoes === true,
    areaProjetos: model.validations.areaProjetos === true,
    seguranca: model.validations.seguranca === true,
    qualidade: model.validations.qualidade === true,
    ti: model.validations.ti === true,
  };
  const common = {
    directorateId: model.directorateId,
    areaId: model.areaId,
    costCenterId: model.costCenterId,
    investmentCharacteristic: model.investmentCharacteristic,
    returnIndicators: model.returnIndicators,
    validations,
    isNewProject: model.isNewProject === true,
    projectName: orNull(model.projectName),
    accountingItem: model.accountingItem.trim(),
    assetDescription: model.assetDescription,
  };
  if (model.isInBudget2026) {
    return {
      ...common,
      isInBudget2026: true,
      orders: model.orders.map((order) => ({ description: order.description, detail: order.detail.trim() })),
      observations: orNull(model.observations),
      budgetedSpendEstimate: model.budgetedSpendEstimate,
      currentSpendEstimate: model.currentSpendEstimate,
    };
  }
  return {
    ...common,
    isInBudget2026: false,
    items: model.items.map((item) => ({ quantity: item.quantity ?? 0, description: item.description.trim() })),
    projectEndEstimate: model.projectEndEstimate,
    spendEstimate: model.spendEstimate,
    justification: model.justification.trim(),
  };
}

import { Money } from '@reqinv/br-utils';
import {
  EXPENSE_DOCUMENT_TYPE_LABELS,
  EXPENSE_DOCUMENT_TYPES,
  topupPayloadSchema,
  type CostCenterDto,
  type ExpenseDocumentType,
  type TopupDto,
  type TopupPayload,
} from '@reqinv/contracts';

/** Linha da grade no formulário: '' representa campo vazio (o schema converte para null). */
export interface ExpenseFormRow {
  id: string;
  issueDate: string;
  nfNumber: string;
  nfSeries: string;
  holderName: string;
  amount: string;
  supplierName: string;
  observation: string;
  costCenterId: string;
  supplierDocument: string;
  documentType: ExpenseDocumentType | '';
  accessKey: string;
  category: string;
  description: string;
  attachmentId: string;
}

export interface TopupFormModel {
  cardIssuer: string;
  cardLastDigits: string;
  holderName: string;
  holderEmail: string;
  periodStart: string;
  periodEnd: string;
  requestedAmount: string;
  requestedAmountJustification: string;
  observations: string;
  balanceAttachmentId: string;
  statementAttachmentIds: string[];
  expenses: ExpenseFormRow[];
}

export function emptyExpenseRow(previous?: ExpenseFormRow, defaults?: { holderName: string }): ExpenseFormRow {
  return {
    id: '',
    issueDate: '',
    nfNumber: '',
    nfSeries: '',
    // "Adicionar linha" copia portador e centro de custo da linha anterior.
    holderName: previous?.holderName ?? defaults?.holderName ?? '',
    amount: '',
    supplierName: '',
    observation: '',
    costCenterId: previous?.costCenterId ?? '',
    supplierDocument: '',
    documentType: '',
    accessKey: '',
    category: '',
    description: '',
    attachmentId: '',
  };
}

export function emptyTopupForm(): TopupFormModel {
  return {
    cardIssuer: '',
    cardLastDigits: '',
    holderName: '',
    holderEmail: '',
    periodStart: '',
    periodEnd: '',
    requestedAmount: '',
    requestedAmountJustification: '',
    observations: '',
    balanceAttachmentId: '',
    statementAttachmentIds: [],
    expenses: [emptyExpenseRow()],
  };
}

export function formFromTopup(topup: TopupDto): TopupFormModel {
  return {
    cardIssuer: topup.cardIssuer ?? '',
    cardLastDigits: topup.cardLastDigits ?? '',
    holderName: topup.holderName ?? '',
    holderEmail: topup.holderEmail ?? '',
    periodStart: topup.periodStart ?? '',
    periodEnd: topup.periodEnd ?? '',
    requestedAmount: topup.requestedAmount ?? '',
    requestedAmountJustification: topup.requestedAmountJustification ?? '',
    observations: topup.observations ?? '',
    balanceAttachmentId: topup.balanceAttachment?.id ?? '',
    statementAttachmentIds: topup.statementAttachments.map((attachment) => attachment.id),
    expenses: topup.expenses.map((expense) => ({
      id: expense.id,
      issueDate: expense.issueDate ?? '',
      nfNumber: expense.nfNumber ?? '',
      nfSeries: expense.nfSeries ?? '',
      holderName: expense.holderName ?? '',
      amount: expense.amount ?? '',
      supplierName: expense.supplierName ?? '',
      observation: expense.observation ?? '',
      costCenterId: expense.costCenter?.id ?? '',
      supplierDocument: expense.supplierDocument ?? '',
      documentType: expense.documentType ?? '',
      accessKey: expense.accessKey ?? '',
      category: expense.category ?? '',
      description: expense.description ?? '',
      attachmentId: expense.attachment?.id ?? '',
    })),
  };
}

/** Converte o modelo do formulário no payload do contrato (mesmas transformações do backend). */
export function toPayload(model: TopupFormModel): TopupPayload {
  return topupPayloadSchema.parse(model);
}

// ---------- Colar do Excel ----------

/** Ordem das colunas aceitas ao colar do Excel (mesma ordem da grade + campos complementares). */
export const PASTE_COLUMNS = [
  'Data emissão NF',
  'NF (número-série)',
  'Portador',
  'Valor',
  'Fornecedor',
  'Observação',
  'Centro de custo (código)',
  'CNPJ/CPF',
  'Tipo de documento',
  'Chave de acesso',
  'Categoria',
  'Descrição',
] as const;

const BR_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value: string): string {
  if (ISO_DATE.test(value)) {
    return value;
  }
  const match = BR_DATE.exec(value);
  return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : '';
}

/** "R$ 1.234,56", "1234,56" ou "1234.56" → "1234.56" (sem ponto flutuante). */
export function parseAmount(value: string): string {
  const cleaned = value.replace(/R\$|\s/g, '');
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  return Money.isValidDecimalString(normalized) ? Money.fromDecimalString(normalized).toDecimalString() : '';
}

/** "90628-1" → número 90628, série 1. */
export function splitNf(value: string): { nfNumber: string; nfSeries: string } {
  const [number = '', series = ''] = value.split(/[-/]/).map((part) => part.trim());
  return { nfNumber: number.replace(/\D/g, ''), nfSeries: series };
}

function parseDocumentType(value: string): ExpenseDocumentType | '' {
  const normalized = value.trim().toUpperCase().replace(/[^A-Z]/g, '');
  return (
    EXPENSE_DOCUMENT_TYPES.find(
      (type) => type === normalized || EXPENSE_DOCUMENT_TYPE_LABELS[type].toUpperCase().replace(/[^A-Z]/g, '') === normalized,
    ) ?? ''
  );
}

/**
 * Converte linhas copiadas do Excel (colunas separadas por TAB) em linhas da grade.
 * Valores que não puderem ser interpretados ficam vazios para o usuário completar.
 */
export function parseExcelRows(
  text: string,
  context: { costCenters: CostCenterDto[]; categories: string[]; previous?: ExpenseFormRow },
): ExpenseFormRow[] {
  let previous = context.previous;
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const cells = line.split('\t').map((cell) => cell.trim());
      const cell = (index: number) => cells[index] ?? '';
      const costCenterCode = cell(6).split(/\s/)[0] ?? '';
      const category = context.categories.find((option) => option.toLowerCase() === cell(10).toLowerCase()) ?? '';
      const base = emptyExpenseRow(previous);
      const row: ExpenseFormRow = {
        ...base,
        issueDate: parseDate(cell(0)),
        ...splitNf(cell(1)),
        holderName: cell(2) || base.holderName,
        amount: parseAmount(cell(3)),
        supplierName: cell(4),
        observation: cell(5),
        costCenterId: context.costCenters.find((costCenter) => costCenter.code === costCenterCode)?.id ?? base.costCenterId,
        supplierDocument: cell(7),
        documentType: parseDocumentType(cell(8)),
        accessKey: cell(9).replace(/\D/g, ''),
        category,
        description: cell(11),
      };
      previous = row;
      return row;
    });
}

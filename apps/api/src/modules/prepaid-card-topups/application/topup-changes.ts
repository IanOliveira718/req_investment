import { formatCpfOrCnpj, Money } from '@reqinv/br-utils';
import {
  EXPENSE_DOCUMENT_TYPE_LABELS,
  EXPENSE_FISCAL_STATUS_LABELS,
  FISCAL_REJECTION_REASON_LABELS,
  SUPPLIER_REGISTRATION_LABELS,
  TOPUP_STATUS_LABELS,
  type FieldChange,
} from '@reqinv/contracts';
import type { TopupExpenseState, TopupState } from '../domain/prepaid-card-topup';

/** Nomes legíveis para ids exibidos no LOG (centros de custo e anexos). */
export interface ChangeNames {
  costCenters: Map<string, string>;
  attachments: Map<string, string>;
}

interface FlatField {
  field: string;
  label: string;
  value: string | null;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function formatDate(value: string | null): string | null {
  const match = value ? ISO_DATE.exec(value) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

function formatMoney(value: string | null): string | null {
  return value && Money.isValidDecimalString(value) ? Money.fromDecimalString(value).formatBrl() : value;
}

function attachmentList(ids: string[], names: ChangeNames): string | null {
  if (ids.length === 0) {
    return null;
  }
  return ids.map((id) => names.attachments.get(id) ?? 'arquivo').join(', ');
}

export function expenseLabel(expense: TopupExpenseState, index: number): string {
  const { nfNumber, nfSeries, supplierName } = expense.fields;
  const note = nfNumber ? `NF ${nfNumber}${nfSeries ? `-${nfSeries}` : ''}` : 'sem NF';
  return `Linha ${index + 1} (${note}${supplierName ? ` — ${supplierName}` : ''})`;
}

function flattenExpense(expense: TopupExpenseState, index: number, names: ChangeNames): FlatField[] {
  const key = expense.id ?? `new-${index}`;
  const prefix = expenseLabel(expense, index);
  const { fields, fiscal } = expense;
  const entries: Array<[string, string, string | null]> = [
    ['issueDate', 'Data emissão NF', formatDate(fields.issueDate)],
    ['nfNumber', 'NF', fields.nfNumber ? `${fields.nfNumber}${fields.nfSeries ? `-${fields.nfSeries}` : ''}` : null],
    ['holderName', 'Portador', fields.holderName],
    ['amount', 'Valor', formatMoney(fields.amount)],
    ['supplierName', 'Fornecedor', fields.supplierName],
    ['observation', 'Observação', fields.observation],
    ['costCenterId', 'Centro de custo', fields.costCenterId ? (names.costCenters.get(fields.costCenterId) ?? fields.costCenterId) : null],
    ['supplierDocument', 'CNPJ/CPF', fields.supplierDocument ? formatCpfOrCnpj(fields.supplierDocument) : null],
    ['documentType', 'Tipo de documento', fields.documentType ? EXPENSE_DOCUMENT_TYPE_LABELS[fields.documentType] : null],
    ['accessKey', 'Chave de acesso', fields.accessKey],
    ['category', 'Categoria', fields.category],
    ['description', 'Descrição', fields.description],
    ['attachmentId', 'Nota fiscal anexada', fields.attachmentId ? (names.attachments.get(fields.attachmentId) ?? 'arquivo') : null],
    ['accountingAccount', 'Conta contábil', expense.accountingAccount],
    [
      'fiscalStatus',
      'Situação fiscal',
      fiscal.status === 'REJECTED' && fiscal.rejectionReason
        ? `${EXPENSE_FISCAL_STATUS_LABELS.REJECTED} — ${FISCAL_REJECTION_REASON_LABELS[fiscal.rejectionReason]}${fiscal.rejectionDetail ? `: ${fiscal.rejectionDetail}` : ''}`
        : EXPENSE_FISCAL_STATUS_LABELS[fiscal.status],
    ],
    ['supplierRegistration', 'Fornecedor no Protheus', fiscal.supplierRegistration ? SUPPLIER_REGISTRATION_LABELS[fiscal.supplierRegistration] : null],
    [
      'protheusSupplier',
      'Código/loja do fornecedor',
      fiscal.protheusSupplierCode ? `${fiscal.protheusSupplierCode}/${fiscal.protheusSupplierStore ?? ''}` : null,
    ],
    ['documentTypeConfirmed', 'Tipo de documento confirmado', fiscal.documentTypeConfirmed ? EXPENSE_DOCUMENT_TYPE_LABELS[fiscal.documentTypeConfirmed] : null],
  ];
  return entries.map(([field, label, value]) => ({ field: `expenses.${key}.${field}`, label: `${prefix} — ${label}`, value }));
}

function flatten(state: TopupState, names: ChangeNames): FlatField[] {
  const { header, accounting, topup } = state;
  const entries: Array<[string, string, string | null]> = [
    ['status', 'Status', TOPUP_STATUS_LABELS[state.status]],
    ['cardIssuer', 'Operadora do cartão', header.cardIssuer],
    ['cardLastDigits', 'Final do cartão', header.cardLastDigits],
    ['holderName', 'Portador', header.holderName],
    ['holderEmail', 'E-mail do portador', header.holderEmail],
    ['periodStart', 'Período — início', formatDate(header.periodStart)],
    ['periodEnd', 'Período — fim', formatDate(header.periodEnd)],
    ['requestedAmount', 'Valor solicitado', formatMoney(header.requestedAmount)],
    ['requestedAmountJustification', 'Justificativa do valor', header.requestedAmountJustification],
    ['observations', 'Observações', header.observations],
    ['balanceAttachmentId', 'Print do saldo', header.balanceAttachmentId ? attachmentList([header.balanceAttachmentId], names) : null],
    ['statementAttachmentIds', 'Prints do extrato', attachmentList(header.statementAttachmentIds, names)],
    ['accountingDocument', 'Documento/lote Protheus', accounting.document],
    ['accountingDate', 'Data do lançamento', formatDate(accounting.date)],
    ['accountingNotes', 'Observações do Contábil', accounting.notes],
    ['returnReason', 'Motivo da devolução', state.returnReason],
    ['toppedUpAmount', 'Valor recarregado', formatMoney(topup.amount)],
    ['toppedUpAt', 'Data da recarga', formatDate(topup.date)],
    ['topupJustification', 'Justificativa do valor recarregado', topup.justification],
    ['receiptAttachmentIds', 'Comprovantes da recarga', attachmentList(state.receiptAttachmentIds, names)],
  ];
  return [
    ...entries.map(([field, label, value]) => ({ field, label, value })),
    ...state.expenses.flatMap((expense, index) => flattenExpense(expense, index, names)),
  ];
}

/** Lista de mudanças "antes → depois" gravada no LOG de cada ação. */
export function describeTopupChanges(before: TopupState | null, after: TopupState, names: ChangeNames): FieldChange[] {
  const previous = new Map((before ? flatten(before, names) : []).map((entry) => [entry.field, entry]));
  const current = flatten(after, names);
  const changes: FieldChange[] = [];
  for (const entry of current) {
    const old = previous.get(entry.field);
    previous.delete(entry.field);
    const beforeValue = old?.value ?? null;
    if (beforeValue !== entry.value) {
      changes.push({ field: entry.field, label: entry.label, before: beforeValue, after: entry.value });
    }
  }
  // Linhas removidas: o que sobrou do "antes" sem correspondente no "depois".
  for (const entry of previous.values()) {
    if (entry.value !== null) {
      changes.push({ field: entry.field, label: entry.label, before: entry.value, after: null });
    }
  }
  return changes;
}

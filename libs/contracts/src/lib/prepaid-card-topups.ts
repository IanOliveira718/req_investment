import {
  isValidCpfOrCnpj,
  isValidNfeAccessKey,
  Money,
  nfeAccessKeyModel,
  unmaskDocument,
} from '@reqinv/br-utils';
import { z } from 'zod';
import type { UserRef } from './common';
import type { InvestmentRequestHistoryEntryDto } from './investment-requests';
import { MONEY_PATTERN, moneySchema, uuidSchema } from './common';

/** Prefixo do número exibido: RCP-AAAA-NNNNNN. */
export const TOPUP_CODE_PREFIX = 'RCP';
export const MAX_TOPUP_EXPENSES = 200;
export const MAX_STATEMENT_ATTACHMENTS = 20;
export const MAX_RECEIPT_ATTACHMENTS = 10;
export const MAX_MESSAGE_RECIPIENTS = 20;
const SHORT_TEXT_MAX = 160;
const NAME_MAX = 120;
const LINE_TEXT_MAX = 500;
const LONG_TEXT_MAX = 2000;
const MESSAGE_BODY_MAX = 10_000;
const SUBJECT_MAX = 200;
const REASON_MIN = 5;
const JUSTIFICATION_MIN = 10;
const NF_NUMBER_MAX = 20;
const NF_SERIES_MAX = 5;
const PROTHEUS_CODE_MAX = 20;
const PROTHEUS_STORE_MAX = 10;
const ACCOUNTING_FIELD_MAX = 40;
const CARD_DIGITS = /^\d{4}$/;
const NF_NUMBER_PATTERN = /^\d+$/;
const DIGITS_ONLY = /\D/g;

// ---------- Enumerações ----------

export const TOPUP_STATUSES = [
  'DRAFT',
  'PENDING_ACCOUNTING',
  'PENDING_FISCAL',
  'RETURNED',
  'PENDING_TOPUP',
  'TOPUP_SCHEDULED',
  'COMPLETED',
  'CANCELED',
] as const;
export type TopupStatus = (typeof TOPUP_STATUSES)[number];

export const TOPUP_STATUS_LABELS: Record<TopupStatus, string> = {
  DRAFT: 'Rascunho',
  PENDING_ACCOUNTING: 'Em lançamento contábil',
  PENDING_FISCAL: 'Em análise fiscal',
  RETURNED: 'Devolvida ao solicitante',
  PENDING_TOPUP: 'Aguardando recarga',
  TOPUP_SCHEDULED: 'Recarga efetuada – envio agendado',
  COMPLETED: 'Concluída',
  CANCELED: 'Cancelada',
};

export const EXPENSE_FISCAL_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED'] as const;
export type ExpenseFiscalStatus = (typeof EXPENSE_FISCAL_STATUSES)[number];
export const EXPENSE_FISCAL_STATUS_LABELS: Record<ExpenseFiscalStatus, string> = {
  PENDING: 'Pendente',
  ACCEPTED: 'Aceita',
  REJECTED: 'Rejeitada',
};

export const EXPENSE_DOCUMENT_TYPES = ['NFE', 'NFCE', 'NFSE', 'RECIBO', 'OUTRO'] as const;
export type ExpenseDocumentType = (typeof EXPENSE_DOCUMENT_TYPES)[number];
export const EXPENSE_DOCUMENT_TYPE_LABELS: Record<ExpenseDocumentType, string> = {
  NFE: 'NF-e',
  NFCE: 'NFC-e',
  NFSE: 'NFS-e',
  RECIBO: 'Recibo',
  OUTRO: 'Outro',
};
/** Modelo esperado na chave de acesso por tipo de documento. */
const ACCESS_KEY_MODEL_BY_TYPE: Partial<Record<ExpenseDocumentType, string>> = { NFE: '55', NFCE: '65' };

export const FISCAL_REJECTION_REASONS = [
  'ILLEGIBLE',
  'WRONG_TAKER',
  'INVALID_OR_CANCELED',
  'AMOUNT_OR_DATE_MISMATCH',
  'NOT_ALLOWED_BY_POLICY',
  'DUPLICATE',
  'OTHER',
] as const;
export type FiscalRejectionReason = (typeof FISCAL_REJECTION_REASONS)[number];
export const FISCAL_REJECTION_REASON_LABELS: Record<FiscalRejectionReason, string> = {
  ILLEGIBLE: 'Nota ilegível',
  WRONG_TAKER: 'Nota não emitida em nome da empresa (CNPJ do tomador incorreto)',
  INVALID_OR_CANCELED: 'Documento inválido ou cancelado',
  AMOUNT_OR_DATE_MISMATCH: 'Valor ou data divergentes',
  NOT_ALLOWED_BY_POLICY: 'Despesa não permitida pela política',
  DUPLICATE: 'Nota duplicada',
  OTHER: 'Outro',
};

export const SUPPLIER_REGISTRATIONS = ['ALREADY_REGISTERED', 'REGISTERED_NOW'] as const;
export type SupplierRegistration = (typeof SUPPLIER_REGISTRATIONS)[number];
export const SUPPLIER_REGISTRATION_LABELS: Record<SupplierRegistration, string> = {
  ALREADY_REGISTERED: 'Fornecedor já cadastrado',
  REGISTERED_NOW: 'Fornecedor cadastrado agora',
};

export const SCHEDULED_MESSAGE_STATUSES = ['SCHEDULED', 'SENDING', 'SENT', 'FAILED', 'CANCELED'] as const;
export type ScheduledMessageStatus = (typeof SCHEDULED_MESSAGE_STATUSES)[number];
export const SCHEDULED_MESSAGE_STATUS_LABELS: Record<ScheduledMessageStatus, string> = {
  SCHEDULED: 'Agendada',
  SENDING: 'Enviando',
  SENT: 'Enviada',
  FAILED: 'Falha no envio',
  CANCELED: 'Cancelada',
};

// ---------- Helpers de schema (o formulário trabalha com '' para campo vazio) ----------

const blankToNull = (value: string | null): string | null => (value === null || value === '' ? null : value);

const nullableText = (max: number) =>
  z.string().trim().max(max, { error: `Máximo de ${max} caracteres` }).nullable().transform(blankToNull);

const nullableDate = z
  .union([z.literal(''), z.iso.date({ error: 'Data inválida' })])
  .nullable()
  .transform(blankToNull);

const nullableMoney = z
  .union([z.literal(''), z.string().regex(MONEY_PATTERN, { error: 'Valor inválido' })])
  .nullable()
  .transform(blankToNull);

const nullableUuid = z.union([z.literal(''), uuidSchema]).nullable().transform(blankToNull);

const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.literal(''), z.enum(values, { error: 'Opção inválida' })])
    .nullable()
    .transform((value) => (value === '' || value === null ? null : (value as T[number])));

const nullableSupplierDocument = z
  .string()
  .trim()
  .max(20)
  .nullable()
  .transform((value) => (value ? unmaskDocument(value) : null))
  .refine((value) => value === null || isValidCpfOrCnpj(value), { error: 'CNPJ ou CPF inválido' });

const nullableAccessKey = z
  .string()
  .trim()
  .max(60)
  .nullable()
  .transform((value) => (value ? value.replace(DIGITS_ONLY, '') : null))
  .refine((value) => value === null || isValidNfeAccessKey(value), {
    error: 'Chave de acesso inválida (44 dígitos)',
  });

const nullableNfNumber = z
  .string()
  .trim()
  .max(NF_NUMBER_MAX, { error: `Máximo de ${NF_NUMBER_MAX} dígitos` })
  .nullable()
  .transform(blankToNull)
  .refine((value) => value === null || NF_NUMBER_PATTERN.test(value), { error: 'Use apenas números' });

const requiredText = (message: string, max: number) =>
  z.string({ error: message }).trim().min(1, { error: message }).max(max, { error: `Máximo de ${max} caracteres` });

const emailListSchema = (min: number) =>
  z
    .array(z.email({ error: 'E-mail inválido' }).max(254))
    .min(min, { error: 'Informe ao menos um destinatário' })
    .max(MAX_MESSAGE_RECIPIENTS, { error: `Máximo de ${MAX_MESSAGE_RECIPIENTS} destinatários` });

// ---------- Etapa 1: Solicitante (rascunho, edição e envio) ----------

export const topupExpenseSchema = z.strictObject({
  /** Id da linha já gravada (null em linha nova). */
  id: nullableUuid,
  issueDate: nullableDate,
  nfNumber: nullableNfNumber,
  nfSeries: nullableText(NF_SERIES_MAX),
  holderName: nullableText(NAME_MAX),
  amount: nullableMoney,
  supplierName: nullableText(SHORT_TEXT_MAX),
  observation: nullableText(LINE_TEXT_MAX),
  costCenterId: nullableUuid,
  supplierDocument: nullableSupplierDocument,
  documentType: nullableEnum(EXPENSE_DOCUMENT_TYPES),
  accessKey: nullableAccessKey,
  category: nullableText(SHORT_TEXT_MAX),
  description: nullableText(LINE_TEXT_MAX),
  attachmentId: nullableUuid,
});
export type TopupExpensePayload = z.infer<typeof topupExpenseSchema>;
export type TopupExpenseInput = z.input<typeof topupExpenseSchema>;

/**
 * Payload do solicitante (rascunho e edição). Campos vazios são aceitos aqui;
 * a completude é exigida só no envio, por `topupSubmissionIssues` (mesma regra no front e no back).
 */
export const topupPayloadSchema = z.strictObject({
  cardIssuer: nullableText(60),
  cardLastDigits: z
    .union([z.literal(''), z.string().regex(CARD_DIGITS, { error: 'Informe os 4 últimos dígitos' })])
    .nullable()
    .transform(blankToNull),
  holderName: nullableText(NAME_MAX),
  holderEmail: z
    .union([z.literal(''), z.email({ error: 'E-mail inválido' }).max(254)])
    .nullable()
    .transform(blankToNull),
  periodStart: nullableDate,
  periodEnd: nullableDate,
  requestedAmount: nullableMoney,
  requestedAmountJustification: nullableText(LONG_TEXT_MAX),
  observations: nullableText(LONG_TEXT_MAX),
  balanceAttachmentId: nullableUuid,
  statementAttachmentIds: z
    .array(uuidSchema)
    .max(MAX_STATEMENT_ATTACHMENTS, { error: `Máximo de ${MAX_STATEMENT_ATTACHMENTS} arquivos` }),
  expenses: z.array(topupExpenseSchema).max(MAX_TOPUP_EXPENSES, { error: `Máximo de ${MAX_TOPUP_EXPENSES} despesas` }),
});
export type TopupPayload = z.infer<typeof topupPayloadSchema>;
export type TopupPayloadInput = z.input<typeof topupPayloadSchema>;

export interface SubmissionIssue {
  path: Array<string | number>;
  message: string;
}

/** Soma da coluna Valor (linhas com valor válido). */
export function sumExpenses(expenses: ReadonlyArray<{ amount: string | null }>): Money {
  return expenses.reduce(
    (total, expense) =>
      expense.amount && Money.isValidDecimalString(expense.amount) ? total.add(Money.fromDecimalString(expense.amount)) : total,
    Money.zero(),
  );
}

/** Chave usada no alerta de nota duplicada: CNPJ + número + série, ou a chave de acesso. */
export function noteIdentityKeys(expense: {
  supplierDocument: string | null;
  nfNumber: string | null;
  nfSeries: string | null;
  accessKey: string | null;
}): string[] {
  const keys: string[] = [];
  if (expense.supplierDocument && expense.nfNumber) {
    const number = expense.nfNumber.replace(/^0+/, '') || '0';
    keys.push(`doc:${expense.supplierDocument}|${number}|${(expense.nfSeries ?? '').toUpperCase()}`);
  }
  if (expense.accessKey) {
    keys.push(`key:${expense.accessKey}`);
  }
  return keys;
}

const REQUIRED_EXPENSE_FIELDS: Array<[keyof TopupExpensePayload, string]> = [
  ['issueDate', 'Informe a data de emissão da NF'],
  ['nfNumber', 'Informe o número da NF'],
  ['nfSeries', 'Informe a série da NF'],
  ['holderName', 'Informe o portador do cartão'],
  ['amount', 'Informe o valor'],
  ['supplierName', 'Informe o fornecedor'],
  ['costCenterId', 'Selecione o centro de custo'],
  ['supplierDocument', 'Informe o CNPJ ou CPF do fornecedor'],
  ['documentType', 'Selecione o tipo de documento'],
  ['category', 'Selecione a categoria'],
  ['description', 'Informe a descrição ou finalidade'],
  ['attachmentId', 'Anexe a nota fiscal da compra'],
];

const REQUIRED_HEADER_FIELDS: Array<[keyof TopupPayload, string]> = [
  ['cardIssuer', 'Informe a operadora do cartão'],
  ['cardLastDigits', 'Informe os 4 últimos dígitos do cartão'],
  ['holderName', 'Informe o nome do portador'],
  ['holderEmail', 'Informe o e-mail do portador'],
  ['periodStart', 'Informe a data inicial do período'],
  ['periodEnd', 'Informe a data final do período'],
  ['requestedAmount', 'Informe o valor de recarga'],
];

/**
 * Regras de completude para enviar a solicitação (Etapa 1).
 * Usada pelo formulário (superRefine) e revalidada no backend antes do envio.
 */
export function topupSubmissionIssues(payload: TopupPayload): SubmissionIssue[] {
  const issues: SubmissionIssue[] = [];
  for (const [field, message] of REQUIRED_HEADER_FIELDS) {
    if (!payload[field]) {
      issues.push({ path: [field], message });
    }
  }
  if (payload.periodStart && payload.periodEnd && payload.periodEnd < payload.periodStart) {
    issues.push({ path: ['periodEnd'], message: 'A data final deve ser igual ou posterior à inicial' });
  }
  if (!payload.balanceAttachmentId) {
    issues.push({ path: ['balanceAttachmentId'], message: 'Anexe o print do saldo do cartão' });
  }
  if (payload.statementAttachmentIds.length === 0) {
    issues.push({ path: ['statementAttachmentIds'], message: 'Anexe ao menos um print do extrato das compras' });
  }
  if (payload.expenses.length === 0) {
    issues.push({ path: ['expenses'], message: 'Informe ao menos uma despesa' });
  }

  const seenKeys = new Map<string, number>();
  payload.expenses.forEach((expense, index) => {
    for (const [field, message] of REQUIRED_EXPENSE_FIELDS) {
      if (!expense[field]) {
        issues.push({ path: ['expenses', index, field], message });
      }
    }
    if (expense.amount && !Money.fromDecimalString(expense.amount).isPositive()) {
      issues.push({ path: ['expenses', index, 'amount'], message: 'O valor deve ser maior que zero' });
    }
    const expectedModel = expense.documentType ? ACCESS_KEY_MODEL_BY_TYPE[expense.documentType] : undefined;
    if (expectedModel && !expense.accessKey) {
      issues.push({ path: ['expenses', index, 'accessKey'], message: 'Informe a chave de acesso (obrigatória para NF-e e NFC-e)' });
    }
    if (expectedModel && expense.accessKey && nfeAccessKeyModel(expense.accessKey) !== expectedModel) {
      issues.push({ path: ['expenses', index, 'accessKey'], message: 'A chave de acesso não corresponde ao tipo de documento' });
    }
    if (expense.issueDate && payload.periodStart && payload.periodEnd) {
      if (expense.issueDate < payload.periodStart || expense.issueDate > payload.periodEnd) {
        issues.push({ path: ['expenses', index, 'issueDate'], message: 'A data de emissão está fora do período informado' });
      }
    }
    for (const key of noteIdentityKeys(expense)) {
      const firstIndex = seenKeys.get(key);
      if (firstIndex !== undefined) {
        issues.push({
          path: ['expenses', index, 'nfNumber'],
          message: `Nota duplicada na grade (mesma nota da linha ${firstIndex + 1})`,
        });
        break;
      }
      seenKeys.set(key, index);
    }
  });

  if (payload.requestedAmount && payload.expenses.length > 0) {
    const total = sumExpenses(payload.expenses);
    const isDifferent = Money.fromDecimalString(payload.requestedAmount).toDecimalString() !== total.toDecimalString();
    if (isDifferent && (payload.requestedAmountJustification?.length ?? 0) < JUSTIFICATION_MIN) {
      issues.push({
        path: ['requestedAmountJustification'],
        message: `O valor solicitado é diferente do total das despesas: justifique (mínimo de ${JUSTIFICATION_MIN} caracteres)`,
      });
    }
  }
  return issues;
}

/** Schema do formulário no envio: formato + completude. */
export const topupSubmissionSchema = topupPayloadSchema.superRefine((value, ctx) => {
  for (const issue of topupSubmissionIssues(value)) {
    ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
  }
});

// ---------- Etapa 2: Contábil ----------

export const accountingConclusionSchema = z.strictObject({
  accountingDocument: requiredText('Informe o documento ou lote contábil', ACCOUNTING_FIELD_MAX),
  accountingDate: z.iso.date({ error: 'Informe a data do lançamento' }),
  accountingNotes: nullableText(LONG_TEXT_MAX),
  expenses: z
    .array(
      z.strictObject({
        id: uuidSchema,
        accountingAccount: requiredText('Informe a conta contábil', ACCOUNTING_FIELD_MAX),
        costCenterId: z.uuid({ error: 'Selecione o centro de custo' }),
      }),
    )
    .min(1)
    .max(MAX_TOPUP_EXPENSES),
});
export type AccountingConclusionRequest = z.infer<typeof accountingConclusionSchema>;
export type AccountingConclusionInput = z.input<typeof accountingConclusionSchema>;

export const returnTopupSchema = z.strictObject({
  reason: z
    .string({ error: 'Informe o motivo' })
    .trim()
    .min(REASON_MIN, { error: 'Informe o motivo da devolução' })
    .max(LONG_TEXT_MAX),
});
export type ReturnTopupRequest = z.infer<typeof returnTopupSchema>;

// ---------- Etapa 3: Fiscal ----------

export const fiscalExpenseDecisionSchema = z
  .strictObject({
    id: uuidSchema,
    // Entrada como string para o formulário começar sem decisão ('') — o Fiscal precisa escolher.
    decision: z.string().pipe(z.enum(['ACCEPT', 'REJECT'], { error: 'Aceite ou rejeite a nota' })),
    rejectionReason: nullableEnum(FISCAL_REJECTION_REASONS),
    rejectionDetail: nullableText(LINE_TEXT_MAX),
    supplierRegistration: nullableEnum(SUPPLIER_REGISTRATIONS),
    protheusSupplierCode: nullableText(PROTHEUS_CODE_MAX),
    protheusSupplierStore: nullableText(PROTHEUS_STORE_MAX),
    documentType: z.enum(EXPENSE_DOCUMENT_TYPES, { error: 'Confirme o tipo de documento' }),
  })
  .superRefine((value, ctx) => {
    if (value.decision === 'REJECT') {
      if (!value.rejectionReason) {
        ctx.addIssue({ code: 'custom', path: ['rejectionReason'], message: 'Selecione o motivo da rejeição' });
      }
      if (value.rejectionReason === 'OTHER' && (value.rejectionDetail?.length ?? 0) < REASON_MIN) {
        ctx.addIssue({ code: 'custom', path: ['rejectionDetail'], message: 'Descreva o motivo da rejeição' });
      }
      return;
    }
    if (!value.supplierRegistration) {
      ctx.addIssue({ code: 'custom', path: ['supplierRegistration'], message: 'Informe a situação do fornecedor no Protheus' });
    }
    if (!value.protheusSupplierCode) {
      ctx.addIssue({ code: 'custom', path: ['protheusSupplierCode'], message: 'Informe o código do fornecedor' });
    }
    if (!value.protheusSupplierStore) {
      ctx.addIssue({ code: 'custom', path: ['protheusSupplierStore'], message: 'Informe a loja do fornecedor' });
    }
  });
export type FiscalExpenseDecision = z.infer<typeof fiscalExpenseDecisionSchema>;
export type FiscalExpenseDecisionInput = z.input<typeof fiscalExpenseDecisionSchema>;

export const fiscalConclusionSchema = z.strictObject({
  expenses: z.array(fiscalExpenseDecisionSchema).min(1).max(MAX_TOPUP_EXPENSES),
});
export type FiscalConclusionRequest = z.infer<typeof fiscalConclusionSchema>;

// ---------- Etapa 4: Financeiro ----------

export const scheduledMessageSchema = z.strictObject({
  sendAt: z.iso.datetime({ offset: true, error: 'Informe a data e a hora de envio' }),
  to: emailListSchema(1),
  cc: emailListSchema(0),
  subject: requiredText('Informe o assunto', SUBJECT_MAX),
  body: requiredText('Informe o texto da mensagem', MESSAGE_BODY_MAX),
});
export type ScheduledMessageRequest = z.infer<typeof scheduledMessageSchema>;

export const topupRegistrationSchema = z.strictObject({
  toppedUpAmount: moneySchema,
  toppedUpAt: z.iso.date({ error: 'Informe a data da recarga' }),
  topupJustification: nullableText(LONG_TEXT_MAX),
  receiptAttachmentIds: z
    .array(uuidSchema)
    .min(1, { error: 'Anexe o comprovante da recarga' })
    .max(MAX_RECEIPT_ATTACHMENTS),
  message: scheduledMessageSchema,
});
export type TopupRegistrationRequest = z.infer<typeof topupRegistrationSchema>;
export type TopupRegistrationInput = z.input<typeof topupRegistrationSchema>;

export const cancelTopupSchema = z.strictObject({
  comment: z.string().trim().max(LONG_TEXT_MAX).nullable(),
});
export type CancelTopupRequest = z.infer<typeof cancelTopupSchema>;

/** Modelo padrão da mensagem ao solicitante/portador (editável pelo Financeiro antes de agendar). */
export const TOPUP_MESSAGE_TEMPLATE = {
  subject: 'Recarga do cartão {cartao} efetuada — {numero}',
  body:
    'Olá,\n\nInformamos que a recarga do cartão {cartao} referente à solicitação {numero} foi efetuada ' +
    'em {dataRecarga}, no valor de {valor}.\n\nO comprovante segue em anexo.\n\nAtenciosamente,\nFinanceiro',
} as const;

export function renderTopupMessage(
  template: string,
  data: { code: string; card: string; amount: string; topupDate: string },
): string {
  return template
    .replaceAll('{numero}', data.code)
    .replaceAll('{cartao}', data.card)
    .replaceAll('{valor}', data.amount)
    .replaceAll('{dataRecarga}', data.topupDate);
}

// ---------- Listagens e alerta de duplicidade ----------

export const listTopupsQuerySchema = z.strictObject({
  scope: z.enum(['mine', 'queue', 'all']).default('mine'),
  status: z.enum(TOPUP_STATUSES).optional(),
  cursor: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListTopupsQuery = z.infer<typeof listTopupsQuerySchema>;

export const duplicateCheckRequestSchema = z.strictObject({
  topupId: uuidSchema.nullable(),
  notes: z
    .array(
      z.strictObject({
        supplierDocument: nullableSupplierDocument,
        nfNumber: nullableNfNumber,
        nfSeries: nullableText(NF_SERIES_MAX),
        accessKey: nullableAccessKey,
      }),
    )
    .max(MAX_TOPUP_EXPENSES),
});
export type DuplicateCheckRequest = z.infer<typeof duplicateCheckRequestSchema>;
export type DuplicateCheckInput = z.input<typeof duplicateCheckRequestSchema>;

export interface DuplicateMatchDto {
  index: number;
  requests: Array<{ id: string; code: string }>;
}

// ---------- DTOs ----------

export const ATTACHMENT_KINDS = ['NOTA_FISCAL', 'SALDO_CARTAO', 'EXTRATO', 'COMPROVANTE_RECARGA'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];
export const ATTACHMENT_KIND_LABELS: Record<AttachmentKind, string> = {
  NOTA_FISCAL: 'Nota fiscal',
  SALDO_CARTAO: 'Print do saldo do cartão',
  EXTRATO: 'Print do extrato',
  COMPROVANTE_RECARGA: 'Comprovante da recarga',
};

export interface AttachmentDto {
  id: string;
  kind: AttachmentKind;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: UserRef | null;
}

export interface TopupExpenseDto {
  id: string;
  position: number;
  issueDate: string;
  nfNumber: string;
  nfSeries: string;
  holderName: string;
  amount: string;
  supplierName: string;
  observation: string | null;
  costCenter: { id: string; code: string; name: string } | null;
  supplierDocument: string;
  documentType: ExpenseDocumentType;
  accessKey: string | null;
  category: string;
  description: string;
  attachment: AttachmentDto | null;
  accountingAccount: string | null;
  fiscalStatus: ExpenseFiscalStatus;
  rejectionReason: FiscalRejectionReason | null;
  rejectionDetail: string | null;
  supplierRegistration: SupplierRegistration | null;
  protheusSupplierCode: string | null;
  protheusSupplierStore: string | null;
  documentTypeConfirmed: ExpenseDocumentType | null;
  fiscalDecidedBy: UserRef | null;
  fiscalDecidedAt: string | null;
  /** Outras solicitações do portal com a mesma nota (alerta para o Fiscal). */
  duplicates: Array<{ id: string; code: string }>;
}

/** Linha em rascunho (campos podem estar vazios). */
export type TopupDraftExpenseDto = {
  [K in keyof TopupExpenseDto]: K extends 'id' | 'position' | 'fiscalStatus' | 'duplicates'
    ? TopupExpenseDto[K]
    : TopupExpenseDto[K] | null;
};

export interface ScheduledMessageDto {
  id: string;
  status: ScheduledMessageStatus;
  sendAt: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  sentAt: string | null;
  lastError: string | null;
}

export interface TopupPermissions {
  canEdit: boolean;
  canSubmit: boolean;
  canCancel: boolean;
  canAccount: boolean;
  canFiscal: boolean;
  canTopup: boolean;
  canManageMessage: boolean;
}

export interface TopupDto {
  id: string;
  code: string;
  status: TopupStatus;
  requester: UserRef;
  /** Só preenchido para quem agenda a mensagem (Financeiro); null para os demais. */
  requesterEmail: string | null;
  cardIssuer: string | null;
  cardLastDigits: string | null;
  holderName: string | null;
  holderEmail: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  requestedAmount: string | null;
  requestedAmountJustification: string | null;
  observations: string | null;
  expensesTotal: string;
  expenses: TopupDraftExpenseDto[];
  balanceAttachment: AttachmentDto | null;
  statementAttachments: AttachmentDto[];
  accountingDocument: string | null;
  accountingDate: string | null;
  accountingNotes: string | null;
  returnReason: string | null;
  returnedFrom: 'ACCOUNTING' | 'FISCAL' | null;
  toppedUpAmount: string | null;
  toppedUpAt: string | null;
  topupJustification: string | null;
  receiptAttachments: AttachmentDto[];
  message: ScheduledMessageDto | null;
  permissions: TopupPermissions;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TopupSummaryDto {
  id: string;
  code: string;
  status: TopupStatus;
  requester: UserRef;
  holderName: string | null;
  requestedAmount: string | null;
  expensesCount: number;
  rejectedCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Histórico (LOG) da solicitação: mesmo formato do histórico da Requisição de Investimento. */
export type TopupHistoryEntryDto = InvestmentRequestHistoryEntryDto;

/** Resposta do BFF da tela de detalhe: solicitação + histórico em uma chamada. */
export interface TopupDetailResponse {
  topup: TopupDto;
  history: TopupHistoryEntryDto[];
}

/** Anexos aceitos: PDF, imagens e XML de nota (tipo conferido pelo conteúdo no backend). */
export const ATTACHMENT_ACCEPT = '.pdf,.png,.jpg,.jpeg,.xml,application/pdf,image/png,image/jpeg,text/xml,application/xml';
export const ATTACHMENT_MAX_MB = 10;

const TOPUP_SEQUENCE_DIGITS = 6;
const topupYearFormatter = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'America/Sao_Paulo' });

/** Número amigável: RCP-2026-000123 (ano no fuso de São Paulo). */
export function formatTopupCode(seq: number, createdAt: Date): string {
  return `${TOPUP_CODE_PREFIX}-${topupYearFormatter.format(createdAt)}-${String(seq).padStart(TOPUP_SEQUENCE_DIGITS, '0')}`;
}

export const uploadAttachmentQuerySchema = z.strictObject({
  kind: z.enum(ATTACHMENT_KINDS, { error: 'Tipo de anexo inválido' }),
});
export type UploadAttachmentQuery = z.infer<typeof uploadAttachmentQuerySchema>;

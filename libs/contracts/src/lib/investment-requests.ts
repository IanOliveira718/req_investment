import { z } from 'zod';
import type { FieldChange, UserRef } from './common';
import { moneySchema, uuidSchema, yesNoSchema } from './common';
import type { ValidationKey } from './organization';

export const MAX_REQUEST_LINES = 5;
const MAX_RETURN_INDICATORS = 20;
const MAX_QUANTITY = 1_000_000;
const SHORT_TEXT_MAX = 160;
const ITEM_TEXT_MAX = 500;
const LONG_TEXT_MAX = 5000;
const JUSTIFICATION_MIN = 20;
const COMMENT_MIN_ON_REJECT = 5;
const COMMENT_MAX = 2000;

export const INVESTMENT_REQUEST_STATUSES = [
  'PENDING_CONTROLADORIA',
  'PENDING_AREAS',
  'APPROVED',
  'REJECTED',
  'CANCELED',
] as const;
export type InvestmentRequestStatus = (typeof INVESTMENT_REQUEST_STATUSES)[number];

export const INVESTMENT_REQUEST_STATUS_LABELS: Record<InvestmentRequestStatus, string> = {
  PENDING_CONTROLADORIA: 'Em análise na Controladoria',
  PENDING_AREAS: 'Em aprovação pelas áreas',
  APPROVED: 'Aprovada',
  REJECTED: 'Rejeitada',
  CANCELED: 'Cancelada',
};

/** Chaves (camelCase) das perguntas "Necessita validação ...?" ↔ ValidationKey. */
export const VALIDATION_FIELD_TO_KEY = {
  regulatorios: 'REGULATORIOS',
  diretoriaOperacoes: 'DIRETORIA_OPERACOES',
  areaProjetos: 'AREA_PROJETOS',
  seguranca: 'SEGURANCA',
  qualidade: 'QUALIDADE',
  ti: 'TI',
} as const satisfies Record<string, ValidationKey>;
export type ValidationField = keyof typeof VALIDATION_FIELD_TO_KEY;

const requiredText = (message: string, max: number) =>
  z.string({ error: message }).trim().min(1, { error: message }).max(max, {
    error: `Máximo de ${max} caracteres`,
  });

const validationsSchema = z.strictObject({
  regulatorios: yesNoSchema,
  diretoriaOperacoes: yesNoSchema,
  areaProjetos: yesNoSchema,
  seguranca: yesNoSchema,
  qualidade: yesNoSchema,
  ti: yesNoSchema,
});
export type InvestmentValidations = z.infer<typeof validationsSchema>;

const investmentItemSchema = z.strictObject({
  quantity: z
    .number({ error: 'Informe a quantidade' })
    .int({ error: 'Quantidade deve ser um número inteiro' })
    .min(1, { error: 'Quantidade mínima é 1' })
    .max(MAX_QUANTITY),
  description: requiredText('Descreva o item', ITEM_TEXT_MAX),
});

const budgetOrderSchema = z.strictObject({
  description: requiredText('Selecione a descrição do pedido', SHORT_TEXT_MAX),
  detail: requiredText('Detalhe o pedido', LONG_TEXT_MAX),
});

/** Campos comuns às duas estruturas (cabeçalho + descrição do investimento + projeto). */
const commonShape = {
  directorateId: z.uuid({ error: 'Selecione a diretoria' }),
  areaId: z.uuid({ error: 'Selecione a área' }),
  costCenterId: z.uuid({ error: 'Selecione o centro de custo' }),
  investmentCharacteristic: requiredText('Selecione a característica do investimento', SHORT_TEXT_MAX),
  returnIndicators: z
    .array(z.string().trim().min(1).max(SHORT_TEXT_MAX))
    .min(1, { error: 'Selecione ao menos um indicador de retorno' })
    .max(MAX_RETURN_INDICATORS),
  validations: validationsSchema,
  isNewProject: yesNoSchema,
  projectName: z.string().trim().max(SHORT_TEXT_MAX).nullable(),
  accountingItem: requiredText('Informe o item contábil', 40),
  assetDescription: requiredText('Selecione a descrição do bem', SHORT_TEXT_MAX),
};

/** Consta Orçamento 2026 = NÃO → caracterização do investimento. */
const notInBudgetShape = {
  isInBudget2026: z.literal(false),
  items: z
    .array(investmentItemSchema)
    .min(1, { error: 'Informe ao menos um item' })
    .max(MAX_REQUEST_LINES, { error: `Máximo de ${MAX_REQUEST_LINES} itens` }),
  projectEndEstimate: z.iso.date({ error: 'Informe a estimativa de fim do projeto' }),
  spendEstimate: moneySchema,
  justification: z
    .string({ error: 'Justifique o investimento' })
    .trim()
    .min(JUSTIFICATION_MIN, { error: `Justifique com ao menos ${JUSTIFICATION_MIN} caracteres` })
    .max(LONG_TEXT_MAX),
};

/** Consta Orçamento 2026 = SIM → pedido orçamentário. */
const inBudgetShape = {
  isInBudget2026: z.literal(true),
  orders: z
    .array(budgetOrderSchema)
    .min(1, { error: 'Informe ao menos um pedido' })
    .max(MAX_REQUEST_LINES, { error: `Máximo de ${MAX_REQUEST_LINES} pedidos` }),
  observations: z.string().trim().max(LONG_TEXT_MAX).nullable(),
  budgetedSpendEstimate: moneySchema,
  currentSpendEstimate: moneySchema,
};

function refineProjectName(
  value: { isNewProject: boolean; projectName: string | null },
  ctx: z.RefinementCtx,
): void {
  if (value.isNewProject && !value.projectName?.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['projectName'],
      message: 'Informe o nome do projeto novo',
    });
  }
}

const notInBudgetSchema = z
  .strictObject({ ...commonShape, ...notInBudgetShape })
  .superRefine(refineProjectName);
const inBudgetSchema = z
  .strictObject({ ...commonShape, ...inBudgetShape })
  .superRefine(refineProjectName);

/** Payload de criação e de edição (Controladoria). Fonte única de validação front + back. */
export const investmentRequestPayloadSchema = z.discriminatedUnion(
  'isInBudget2026',
  [notInBudgetSchema, inBudgetSchema],
  { error: 'Informe se consta no Orçamento 2026' },
);
export type InvestmentRequestPayload = z.infer<typeof investmentRequestPayloadSchema>;
export type NotInBudgetPayload = z.infer<typeof notInBudgetSchema>;
export type InBudgetPayload = z.infer<typeof inBudgetSchema>;

/**
 * Schema para validar o modelo do formulário (que mantém os campos das duas estruturas).
 * Deriva dos mesmos shapes do payload, sem o modo strict, para não acusar campos da outra estrutura.
 */
export function investmentRequestFormSchema(isInBudget2026: boolean | null) {
  if (isInBudget2026 === null) {
    return z.object({ ...commonShape, isInBudget2026: yesNoSchema });
  }
  const branchShape = isInBudget2026 ? inBudgetShape : notInBudgetShape;
  return z.object({ ...commonShape, ...branchShape }).superRefine(refineProjectName);
}

export const decideStepRequestSchema = z
  .strictObject({
    areaId: uuidSchema,
    decision: z.enum(['APPROVE', 'REJECT'], { error: 'Selecione a decisão' }),
    comment: z.string().trim().max(COMMENT_MAX).nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === 'REJECT' && (value.comment?.length ?? 0) < COMMENT_MIN_ON_REJECT) {
      ctx.addIssue({
        code: 'custom',
        path: ['comment'],
        message: 'Informe o motivo da rejeição',
      });
    }
  });
export type DecideStepRequest = z.infer<typeof decideStepRequestSchema>;

export const cancelRequestSchema = z.strictObject({
  comment: z.string().trim().max(COMMENT_MAX).nullable(),
});
export type CancelRequest = z.infer<typeof cancelRequestSchema>;

export const listInvestmentRequestsQuerySchema = z.strictObject({
  scope: z.enum(['mine', 'all']).default('mine'),
  status: z.enum(INVESTMENT_REQUEST_STATUSES).optional(),
  search: z.string().trim().max(30).optional(),
  cursor: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListInvestmentRequestsQuery = z.infer<typeof listInvestmentRequestsQuerySchema>;

export const listApprovalsQuerySchema = z.strictObject({
  tab: z.enum(['pending', 'decided']).default('pending'),
  cursor: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListApprovalsQuery = z.infer<typeof listApprovalsQuerySchema>;

export type ApprovalStepStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELED';

export const APPROVAL_STEP_STATUS_LABELS: Record<ApprovalStepStatus, string> = {
  PENDING: 'Pendente',
  APPROVED: 'Aprovada',
  REJECTED: 'Rejeitada',
  CANCELED: 'Encerrada',
};

export interface ApprovalStepDto {
  id: string;
  stage: 'CONTROLADORIA' | 'AREA';
  area: { id: string; name: string };
  status: ApprovalStepStatus;
  decidedBy: UserRef | null;
  decidedAt: string | null;
  comment: string | null;
}

export interface InvestmentRequestPermissions {
  canEdit: boolean;
  canCancel: boolean;
  /** Áreas em que o usuário pode decidir agora (Controladoria ou áreas validadoras). */
  decidableAreaIds: string[];
}

export interface InvestmentRequestDto {
  id: string;
  code: string;
  status: InvestmentRequestStatus;
  requester: UserRef;
  directorate: { id: string; name: string };
  area: { id: string; name: string };
  costCenter: { id: string; code: string; name: string };
  isInBudget2026: boolean;
  investmentCharacteristic: string;
  returnIndicators: string[];
  validations: InvestmentValidations;
  isNewProject: boolean;
  projectName: string | null;
  accountingItem: string;
  assetDescription: string;
  items: Array<{ quantity: number; description: string }>;
  projectEndEstimate: string | null;
  spendEstimate: string | null;
  justification: string | null;
  orders: Array<{ description: string; detail: string }>;
  observations: string | null;
  budgetedSpendEstimate: string | null;
  currentSpendEstimate: string | null;
  steps: ApprovalStepDto[];
  permissions: InvestmentRequestPermissions;
  createdAt: string;
  updatedAt: string;
  decidedAt: string | null;
}

export interface InvestmentRequestSummaryDto {
  id: string;
  code: string;
  status: InvestmentRequestStatus;
  requester: UserRef;
  area: { id: string; name: string };
  costCenter: { code: string; name: string };
  isInBudget2026: boolean;
  /** Estimativa de gasto (NÃO) ou estimativa atual (SIM). */
  estimatedAmount: string;
  pendingAreaNames: string[];
  createdAt: string;
}

export interface ApprovalInboxItemDto extends InvestmentRequestSummaryDto {
  step: {
    id: string;
    stage: 'CONTROLADORIA' | 'AREA';
    area: { id: string; name: string };
    status: ApprovalStepStatus;
    decidedAt: string | null;
    waitingSince: string;
  };
}

export interface InvestmentRequestHistoryEntryDto {
  id: string;
  action: string;
  actor: UserRef | null;
  changes: FieldChange[];
  comment: string | null;
  createdAt: string;
}

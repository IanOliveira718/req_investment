import { z } from 'zod';

/** Limite máximo de itens por página em listagens (Seção 6). */
export const MAX_PAGE_LIMIT = 100;
export const DEFAULT_PAGE_LIMIT = 20;
/** Decimal(15, 2): até 13 dígitos inteiros e 2 casas decimais. */
export const MONEY_PATTERN = /^\d{1,13}(\.\d{1,2})?$/;
const NON_ZERO_DIGIT = /[1-9]/;

export const uuidSchema = z.uuid({ error: 'Identificador inválido' });

/** Dinheiro trafega como string decimal com ponto ("1234.56"). Nunca number. */
export const moneySchema = z
  .string({ error: 'Informe o valor' })
  .regex(MONEY_PATTERN, { error: 'Valor inválido' })
  .refine((value) => NON_ZERO_DIGIT.test(value), { error: 'O valor deve ser maior que zero' });

export const yesNoSchema = z.boolean({ error: 'Selecione Sim ou Não' });

export const cursorPaginationQuerySchema = z.strictObject({
  cursor: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
});
export type CursorPaginationQuery = z.infer<typeof cursorPaginationQuerySchema>;

export interface CursorPage<T> {
  data: T[];
  meta: { nextCursor: string | null; hasMore: boolean };
}

/** Problem Details (RFC 9457). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  traceId?: string;
  errors?: Array<{ field: string; message: string }>;
}

export interface FieldChange {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
}

export interface UserRef {
  id: string;
  name: string;
}

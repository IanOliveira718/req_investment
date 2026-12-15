import { z } from 'zod';
import { uuidSchema } from './common';

export const VALIDATION_KEYS = [
  'REGULATORIOS',
  'DIRETORIA_OPERACOES',
  'AREA_PROJETOS',
  'SEGURANCA',
  'QUALIDADE',
  'TI',
] as const;
export type ValidationKey = (typeof VALIDATION_KEYS)[number];

export const VALIDATION_LABELS: Record<ValidationKey, string> = {
  REGULATORIOS: 'Regulatórios',
  DIRETORIA_OPERACOES: 'Diretoria de Operações',
  AREA_PROJETOS: 'Área de Projetos',
  SEGURANCA: 'Segurança',
  QUALIDADE: 'Qualidade',
  TI: 'TI',
};

export const validationKeySchema = z.enum(VALIDATION_KEYS, { error: 'Validação inválida' });

/** Áreas de sistema (perfis do portal): únicas, não removíveis e não renomeáveis. */
export const SYSTEM_AREA_KEYS = ['CONTROLADORIA', 'CONTABIL', 'FISCAL', 'FINANCEIRO'] as const;
export type SystemAreaKey = (typeof SYSTEM_AREA_KEYS)[number];
export const SYSTEM_AREA_LABELS: Record<SystemAreaKey, string> = {
  CONTROLADORIA: 'Controladoria',
  CONTABIL: 'Contábil',
  FISCAL: 'Fiscal',
  FINANCEIRO: 'Financeiro',
};

const MAX_AREA_MEMBERS = 200;
const nameSchema = z.string().trim().min(2, { error: 'Informe o nome' }).max(120);

export const upsertAreaRequestSchema = z.strictObject({
  name: nameSchema,
  directorateId: uuidSchema.nullable(),
  validationKey: validationKeySchema.nullable(),
  memberIds: z.array(uuidSchema).max(MAX_AREA_MEMBERS),
  isActive: z.boolean(),
});
export type UpsertAreaRequest = z.infer<typeof upsertAreaRequestSchema>;

export const upsertDirectorateRequestSchema = z.strictObject({
  name: nameSchema,
  isActive: z.boolean(),
});
export type UpsertDirectorateRequest = z.infer<typeof upsertDirectorateRequestSchema>;

export const upsertCostCenterRequestSchema = z.strictObject({
  code: z.string().trim().min(1, { error: 'Informe o código' }).max(30),
  name: nameSchema,
  areaId: uuidSchema,
  isActive: z.boolean(),
});
export type UpsertCostCenterRequest = z.infer<typeof upsertCostCenterRequestSchema>;

export const LOOKUP_TYPES = [
  'INVESTMENT_CHARACTERISTIC',
  'RETURN_INDICATOR',
  'ASSET_DESCRIPTION',
  'ORDER_DESCRIPTION',
  'EXPENSE_CATEGORY',
] as const;
export type LookupType = (typeof LOOKUP_TYPES)[number];

export const LOOKUP_TYPE_LABELS: Record<LookupType, string> = {
  INVESTMENT_CHARACTERISTIC: 'Característica do investimento',
  RETURN_INDICATOR: 'Indicadores de retorno esperado',
  ASSET_DESCRIPTION: 'Descrição do bem',
  ORDER_DESCRIPTION: 'Descrição do pedido',
  EXPENSE_CATEGORY: 'Categoria da despesa (recarga de cartão)',
};

export const upsertLookupOptionRequestSchema = z.strictObject({
  type: z.enum(LOOKUP_TYPES),
  label: z.string().trim().min(1, { error: 'Informe o texto' }).max(160),
  sortOrder: z.number().int().min(0).max(9999),
  isActive: z.boolean(),
});
export type UpsertLookupOptionRequest = z.infer<typeof upsertLookupOptionRequestSchema>;

export interface DirectorateDto {
  id: string;
  name: string;
  isActive: boolean;
}

export interface AreaDto {
  id: string;
  name: string;
  isControladoria: boolean;
  /** Área de sistema (Controladoria, Contábil, Fiscal, Financeiro). */
  isSystemArea: boolean;
  validationKey: ValidationKey | null;
  directorateId: string | null;
  isActive: boolean;
  members: Array<{ id: string; name: string }>;
}

export interface CostCenterDto {
  id: string;
  code: string;
  name: string;
  areaId: string;
  isActive: boolean;
}

export interface LookupOptionDto {
  id: string;
  type: LookupType;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

export type FormAreaOption = Pick<
  AreaDto,
  'id' | 'name' | 'directorateId' | 'validationKey' | 'isControladoria'
>;

/** Dados de apoio para o formulário de solicitação (somente registros ativos). */
export interface FormOptionsResponse {
  directorates: DirectorateDto[];
  areas: FormAreaOption[];
  costCenters: CostCenterDto[];
  lookups: Record<LookupType, string[]>;
}

import { z } from 'zod';
import type { FieldChange, UserRef } from './common';
import { uuidSchema } from './common';

export const AUDIT_ENTITY_TYPES = [
  'USER',
  'INVESTMENT_REQUEST',
  'AREA',
  'DIRECTORATE',
  'COST_CENTER',
  'LOOKUP_OPTION',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const listAuditLogsQuerySchema = z.strictObject({
  cursor: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
  entityId: uuidSchema.optional(),
  actorId: uuidSchema.optional(),
});
export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;

export interface AuditLogDto {
  id: string;
  entityType: AuditEntityType;
  entityId: string;
  action: string;
  actor: UserRef | null;
  changes: FieldChange[];
  comment: string | null;
  createdAt: string;
}

/** Rótulos PT-BR das ações registradas na auditoria. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  'user.created': 'Usuário criado',
  'user.updated': 'Usuário alterado',
  'user.profile-updated': 'Perfil alterado',
  'user.password-changed': 'Senha alterada',
  'user.password-reset': 'Senha redefinida',
  'user.invite-resent': 'Convite reenviado',
  'investment-request.created': 'Solicitação criada',
  'investment-request.updated': 'Solicitação alterada pela Controladoria',
  'investment-request.controladoria-approved': 'Aprovada pela Controladoria',
  'investment-request.area-approved': 'Aprovada pela área',
  'investment-request.rejected': 'Rejeitada',
  'investment-request.approved': 'Aprovação final',
  'investment-request.canceled': 'Cancelada pelo solicitante',
  'area.created': 'Área criada',
  'area.updated': 'Área alterada',
  'directorate.created': 'Diretoria criada',
  'directorate.updated': 'Diretoria alterada',
  'cost-center.created': 'Centro de custo criado',
  'cost-center.updated': 'Centro de custo alterado',
  'lookup-option.created': 'Opção criada',
  'lookup-option.updated': 'Opção alterada',
};

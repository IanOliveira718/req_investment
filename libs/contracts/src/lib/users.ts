import { z } from 'zod';
import type { AdminRole } from './auth';
import { uuidSchema } from './common';

const MAX_AREAS_PER_USER = 50;

const adminRoleSchema = z.enum(['NONE', 'EDITOR', 'VIEWER'], { error: 'Perfil inválido' });
const nameSchema = z.string().trim().min(3, { error: 'Informe o nome completo' }).max(120);

const userBaseShape = {
  name: nameSchema,
  adminRole: adminRoleSchema,
  /** Somente para VIEWER: null = acesso definitivo; data = acesso temporário. */
  adminRoleExpiresAt: z.iso.datetime({ offset: true, error: 'Data inválida' }).nullable(),
  areaIds: z.array(uuidSchema).max(MAX_AREAS_PER_USER),
};

function refineAdminExpiry(
  value: { adminRole: AdminRole; adminRoleExpiresAt: string | null },
  ctx: z.RefinementCtx,
): void {
  if (value.adminRole !== 'VIEWER' && value.adminRoleExpiresAt !== null) {
    ctx.addIssue({
      code: 'custom',
      path: ['adminRoleExpiresAt'],
      message: 'Expiração só se aplica ao Admin de visualização',
    });
  }
}

export const createUserRequestSchema = z
  .strictObject({
    ...userBaseShape,
    email: z.email({ error: 'Informe um e-mail válido' }).max(254),
  })
  .superRefine(refineAdminExpiry);
export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;

export const updateUserRequestSchema = z
  .strictObject({
    ...userBaseShape,
    isActive: z.boolean(),
  })
  .superRefine(refineAdminExpiry);
export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;

export const updateProfileRequestSchema = z.strictObject({
  name: nameSchema,
});
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

export const listUsersQuerySchema = z.strictObject({
  cursor: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export interface UserDto {
  id: string;
  name: string;
  email: string;
  adminRole: AdminRole;
  adminRoleExpiresAt: string | null;
  isActive: boolean;
  hasPassword: boolean;
  areas: Array<{ id: string; name: string }>;
  createdAt: string;
  updatedAt: string;
}

/** Opção resumida para seletores (ex.: responsáveis de área). */
export interface UserOptionDto {
  id: string;
  name: string;
  email: string;
}

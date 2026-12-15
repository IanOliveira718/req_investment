import { z } from 'zod';
import type { SystemAreaKey } from './organization';

export const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const EMAIL_MAX_LENGTH = 254;

const turnstileTokenSchema = z.string().max(2048).optional();
const emailSchema = z.email({ error: 'Informe um e-mail válido' }).max(EMAIL_MAX_LENGTH);

export const loginRequestSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, { error: 'Informe a senha' }).max(PASSWORD_MAX_LENGTH),
  turnstileToken: turnstileTokenSchema,
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const forgotPasswordRequestSchema = z.strictObject({
  email: emailSchema,
  turnstileToken: turnstileTokenSchema,
});
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const newPasswordSchema = z
  .string({ error: 'Informe a nova senha' })
  .min(PASSWORD_MIN_LENGTH, {
    error: `A senha deve ter ao menos ${PASSWORD_MIN_LENGTH} caracteres`,
  })
  .max(PASSWORD_MAX_LENGTH, { error: 'Senha muito longa' });

export const resetPasswordRequestSchema = z.strictObject({
  token: z.string().min(20).max(200),
  password: newPasswordSchema,
  turnstileToken: turnstileTokenSchema,
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

export const changePasswordRequestSchema = z.strictObject({
  currentPassword: z
    .string()
    .min(1, { error: 'Informe a senha atual' })
    .max(PASSWORD_MAX_LENGTH),
  newPassword: newPasswordSchema,
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export type AdminRole = 'NONE' | 'EDITOR' | 'VIEWER';

export interface MeResponse {
  id: string;
  name: string;
  email: string;
  /** Papel administrativo efetivo (já considera a expiração do acesso temporário). */
  adminRole: AdminRole;
  adminRoleExpiresAt: string | null;
  areas: Array<{ id: string; name: string; isControladoria: boolean }>;
  isControladoria: boolean;
  /** Perfis do portal derivados das áreas de sistema em que o usuário é membro. */
  systemRoles: SystemAreaKey[];
}

export interface PublicConfigResponse {
  turnstile: { enabled: boolean; siteKey: string | null };
}

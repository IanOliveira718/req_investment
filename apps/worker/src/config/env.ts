import { z } from 'zod';

const MIN_POLL_INTERVAL_MS = 500;
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== '' ? value.trim() : undefined));
const booleanFlag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

export const workerEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    APP_BASE_URL: z.url(),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: optionalString,
    EMAIL_DRIVER: z.enum(['mock', 'smtp']).default('mock'),
    EMAIL_MOCK_DIR: z.string().default('tmp/emails'),
    EMAIL_FROM: z.string().min(3),
    SMTP_HOST: optionalString,
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: booleanFlag,
    SMTP_USER: optionalString,
    SMTP_PASSWORD: optionalString,
    OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().min(MIN_POLL_INTERVAL_MS).default(2000),
    OTEL_ENABLED: booleanFlag,
    STORAGE_LOCAL_DIR: z.string().min(1).default('./tmp/storage'),
    SCHEDULED_MESSAGE_POLL_INTERVAL_MS: z.coerce.number().int().min(MIN_POLL_INTERVAL_MS).default(15_000),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_DRIVER === 'smtp' && !env.SMTP_HOST) {
      ctx.addIssue({ code: 'custom', path: ['SMTP_HOST'], message: 'SMTP_HOST é obrigatório com EMAIL_DRIVER=smtp' });
    }
  });

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export function validateWorkerEnv(raw: Record<string, unknown>): WorkerEnv {
  const result = workerEnvSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

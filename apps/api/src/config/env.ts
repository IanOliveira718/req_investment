import { z } from 'zod';

const SECRET_MIN_LENGTH = 32;
const booleanFlag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== '' ? value.trim() : undefined));

export const apiEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_NAME: z.string().default('reqinv'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    APP_BASE_URL: z.url(),
    APP_ORIGINS: z
      .string()
      .min(1)
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    API_PORT: z.coerce.number().int().positive().default(3000),
    TRUST_CLOUDFLARE_IP_HEADER: booleanFlag,
    DATABASE_URL: z.string().min(1),
    REDIS_URL: optionalString,
    JWT_ACCESS_SECRET: z.string().min(SECRET_MIN_LENGTH),
    CSRF_SECRET: z.string().min(SECRET_MIN_LENGTH),
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(15).default(10),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    TURNSTILE_ENABLED: booleanFlag,
    TURNSTILE_SITE_KEY: optionalString,
    TURNSTILE_SECRET_KEY: optionalString,
    TURNSTILE_EXPECTED_HOSTNAME: z.string().default('localhost'),
    PWNED_PASSWORDS_ENABLED: booleanFlag,
    OTEL_ENABLED: booleanFlag,
    STORAGE_DRIVER: z.enum(['local']).default('local'),
    STORAGE_LOCAL_DIR: z.string().min(1).default('./tmp/storage'),
    /** Domínios aceitos nos destinatários da mensagem de recarga (vazio = qualquer domínio). */
    TOPUP_MESSAGE_ALLOWED_DOMAINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((domain) => domain.trim().toLowerCase())
          .filter(Boolean),
      ),
  })
  .superRefine((env, ctx) => {
    if (env.TURNSTILE_ENABLED && (!env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TURNSTILE_SECRET_KEY'],
        message: 'TURNSTILE_SITE_KEY e TURNSTILE_SECRET_KEY são obrigatórios com TURNSTILE_ENABLED=true',
      });
    }
  });

export type ApiEnv = z.infer<typeof apiEnvSchema>;

/** Fail fast: variável ausente ou inválida impede o boot. */
export function validateApiEnv(raw: Record<string, unknown>): ApiEnv {
  const result = apiEnvSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

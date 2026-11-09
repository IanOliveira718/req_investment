import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { ApiEnv } from '../../config/env';
import { HumanVerifier } from '../application/security-ports';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const SITEVERIFY_TIMEOUT_MS = 5_000;

const siteverifyResponseSchema = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
});

/** Validação real no siteverify da Cloudflare: confere success, hostname e action. */
@Injectable()
export class CloudflareTurnstileVerifier extends HumanVerifier {
  private readonly logger = new Logger(CloudflareTurnstileVerifier.name);

  constructor(private readonly config: ConfigService<ApiEnv, true>) {
    super();
  }

  async verify(input: { token: string | undefined; expectedAction: string; remoteIp: string | null }): Promise<boolean> {
    if (!input.token) {
      return false;
    }
    const body = new URLSearchParams({
      secret: this.config.get('TURNSTILE_SECRET_KEY', { infer: true }) ?? '',
      response: input.token,
    });
    if (input.remoteIp) {
      body.set('remoteip', input.remoteIp);
    }
    try {
      const response = await fetch(SITEVERIFY_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
      });
      const parsed = siteverifyResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        this.logger.warn({ status: response.status }, 'turnstile siteverify returned unexpected payload');
        return false;
      }
      const result = parsed.data;
      return (
        result.success &&
        result.hostname === this.config.get('TURNSTILE_EXPECTED_HOSTNAME', { infer: true }) &&
        result.action === input.expectedAction
      );
    } catch (error) {
      this.logger.error({ err: error }, 'turnstile siteverify request failed');
      return false;
    }
  }
}

/** Mock (TURNSTILE_ENABLED=false): aprova sem chamar a Cloudflare. Nunca usar em produção pública. */
@Injectable()
export class DisabledHumanVerifier extends HumanVerifier {
  async verify(): Promise<boolean> {
    return true;
  }
}

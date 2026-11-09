import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '../config/env';
import { IdempotencyStore } from './application/idempotency-store';
import { AuditTrail, Outbox, RequestMetadata } from './application/ports';
import { HumanVerifier } from './application/security-ports';
import { Clock } from './domain/clock';
import { CloudflareTurnstileVerifier, DisabledHumanVerifier } from './infrastructure/human-verifiers';
import { PrismaIdempotencyStore } from './infrastructure/idempotency.store';
import { PrismaService } from './infrastructure/prisma.service';
import {
  ClsRequestMetadata,
  PrismaAuditTrail,
  PrismaOutbox,
  SystemClock,
} from './infrastructure/shared-infrastructure';
import { CsrfProtection } from './presentation/csrf';
import { IdempotencyInterceptor } from './presentation/idempotency.interceptor';

@Global()
@Module({
  providers: [
    PrismaService,
    CsrfProtection,
    IdempotencyInterceptor,
    { provide: Clock, useClass: SystemClock },
    { provide: AuditTrail, useClass: PrismaAuditTrail },
    { provide: Outbox, useClass: PrismaOutbox },
    { provide: RequestMetadata, useClass: ClsRequestMetadata },
    { provide: IdempotencyStore, useClass: PrismaIdempotencyStore },
    {
      provide: HumanVerifier,
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) =>
        config.get('TURNSTILE_ENABLED', { infer: true })
          ? new CloudflareTurnstileVerifier(config)
          : new DisabledHumanVerifier(),
    },
  ],
  exports: [
    PrismaService,
    CsrfProtection,
    IdempotencyInterceptor,
    Clock,
    AuditTrail,
    Outbox,
    RequestMetadata,
    IdempotencyStore,
    HumanVerifier,
  ],
})
export class SharedModule {}

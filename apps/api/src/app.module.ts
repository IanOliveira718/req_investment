import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { ClsPluginTransactional } from '@nestjs-cls/transactional';
import { TransactionalAdapterPrisma } from '@nestjs-cls/transactional-adapter-prisma';
import { trace } from '@opentelemetry/api';
import { ClsModule } from 'nestjs-cls';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request } from 'express';
import { ApiEnv, validateApiEnv } from './config/env';
import { AttachmentsModule } from './modules/attachments/attachments.module';
import { AuditModule } from './modules/audit/audit.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/identity.module';
import { InvestmentRequestsModule } from './modules/investment-requests/investment-requests.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { PrepaidCardTopupsModule } from './modules/prepaid-card-topups/prepaid-card-topups.module';
import { PrismaService } from './shared/infrastructure/prisma.service';
import { CLS_IP_ADDRESS } from './shared/infrastructure/shared-infrastructure';
import { resolveClientIp } from './shared/presentation/client-ip';
import { ProblemDetailsFilter } from './shared/presentation/problem-details.filter';
import {
  AdminGuard,
  AuthGuard,
  CsrfGuard,
  IpThrottlerGuard,
  OriginGuard,
} from './shared/presentation/security.guards';
import { TraceIdMiddleware } from './shared/presentation/trace-id.middleware';
import { SharedModule } from './shared/shared.module';

const DEFAULT_RATE_LIMIT = { ttl: 60_000, limit: 120 };
const REQUEST_ID_HEADER = 'x-request-id';
/** Redaction obrigatória (LGPD): dados pessoais e segredos nunca vão para o log. */
const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-xsrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.token',
  '*.turnstileToken',
  '*.email',
  '*.cpf',
  '*.cnpj',
  '*.telefone',
  '*.phone',
  '*.holderEmail',
  '*.supplierDocument',
  '*.to',
  '*.cc',
];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateApiEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
          genReqId: (req: IncomingMessage, res: ServerResponse) => {
            const incoming = req.headers[REQUEST_ID_HEADER];
            const id = typeof incoming === 'string' && incoming.length <= 100 ? incoming : randomUUID();
            res.setHeader('X-Request-Id', id);
            return id;
          },
          customProps: (req: IncomingMessage) => ({ userId: (req as Request).authUser?.userId }),
          mixin: () => {
            const spanContext = trace.getActiveSpan()?.spanContext();
            return spanContext ? { traceId: spanContext.traceId, spanId: spanContext.spanId } : {};
          },
          autoLogging: { ignore: (req: IncomingMessage) => req.url?.startsWith('/health') ?? false },
          transport:
            config.get('NODE_ENV', { infer: true }) === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
    SharedModule,
    ClsModule.forRootAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => ({
        middleware: {
          mount: true,
          setup: (cls, req: Request) => {
            const clientIp = resolveClientIp(req, config.get('TRUST_CLOUDFLARE_IP_HEADER', { infer: true }));
            req.clientIp = clientIp;
            cls.set(CLS_IP_ADDRESS, clientIp);
          },
        },
      }),
      plugins: [
        new ClsPluginTransactional({
          imports: [SharedModule],
          adapter: new TransactionalAdapterPrisma({
            prismaInjectionToken: PrismaService,
            sqlFlavor: 'postgresql',
          }),
        }),
      ],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => {
        const redisUrl = config.get('REDIS_URL', { infer: true });
        return {
          throttlers: [DEFAULT_RATE_LIMIT],
          // Sem Redis o contador fica em memória: válido apenas para uma instância.
          storage: redisUrl ? new ThrottlerStorageRedisService(redisUrl) : undefined,
        };
      },
    }),
    HealthModule,
    IdentityModule,
    OrganizationModule,
    InvestmentRequestsModule,
    AttachmentsModule,
    PrepaidCardTopupsModule,
    AuditModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    // Ordem importa: rate limit → origem → autenticação → CSRF → RBAC admin.
    { provide: APP_GUARD, useClass: IpThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: AdminGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TraceIdMiddleware).forRoutes('*path');
  }
}

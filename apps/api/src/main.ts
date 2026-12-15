// O tracing precisa ser o primeiro import para instrumentar os demais módulos.
import './tracing';
import { Logger as NestLogger, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import type { ApiEnv } from './config/env';

const API_PREFIX = 'api/v1';
const JSON_BODY_LIMIT = '200kb';
// Upload de anexos (corpo bruto); o limite de negócio (10 MB) é conferido no use case.
const RAW_BODY_LIMIT = '11mb';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  const config = app.get<ConfigService<ApiEnv, true>>(ConfigService);

  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.useBodyParser('raw', { limit: RAW_BODY_LIMIT, type: 'application/octet-stream' });
  app.use(
    helmet({
      // API só devolve JSON: CSP mínima que bloqueia qualquer conteúdo ativo.
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(cookieParser());
  // Respostas da API nunca são armazenadas por proxies/borda (dados autenticados).
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.setGlobalPrefix(API_PREFIX, {
    exclude: [
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });
  app.enableShutdownHooks();

  if (!config.get('TURNSTILE_ENABLED', { infer: true })) {
    logger.warn('Turnstile disabled (TURNSTILE_ENABLED=false): bot protection is mocked');
  }
  if (!config.get('REDIS_URL', { infer: true })) {
    logger.warn('REDIS_URL not set: rate limiting uses in-memory storage (single instance only)');
  }

  const port = config.get('API_PORT', { infer: true });
  await app.listen(port);
  new NestLogger('Bootstrap').log(`API listening on port ${port} (/${API_PREFIX})`);
}

void bootstrap();

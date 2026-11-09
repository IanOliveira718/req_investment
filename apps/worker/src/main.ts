import './tracing';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { WorkerModule } from './worker.module';

/** Processo standalone (sem HTTP): relay do outbox, envio de e-mails e jobs de manutenção. */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  // Graceful shutdown: encerra polling e workers do BullMQ antes de sair.
  app.enableShutdownHooks();
  app.get(Logger).log('worker started');
}

void bootstrap();

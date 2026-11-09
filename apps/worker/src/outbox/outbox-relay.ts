import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { Job, Queue, Worker } from 'bullmq';
import type { WorkerEnv } from '../config/env';
import { NotificationHandler } from '../notifications/notification-handler';
import { PrismaService } from '../shared/prisma.service';
import { redisConnectionFromUrl } from '../shared/redis-connection';

const BATCH_SIZE = 20;
const CLAIM_LEASE_SECONDS = 120;
const MAX_ATTEMPTS = 6;
const BASE_BACKOFF_MS = 5_000;
const MAX_ERROR_LENGTH = 1_000;
const QUEUE_NAME = 'notifications';

interface ClaimedEvent {
  id: string;
  type: string;
  payload: Prisma.JsonValue;
  attempts: number;
}

interface NotificationJob {
  eventId: string;
  type: string;
  payload: Prisma.JsonValue;
}

/**
 * Relay do outbox transacional.
 * - Com REDIS_URL: publica cada evento no BullMQ (jobId = id do evento → sem duplicidade),
 *   com retry exponencial; jobs que esgotam as tentativas ficam no conjunto "failed" (dead-letter).
 * - Sem REDIS_URL: processa direto do Postgres, com backoff exponencial e dead-letter na própria tabela.
 */
@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxRelay.name);
  private readonly pollIntervalMs: number;
  private readonly redisUrl: string | undefined;
  private timer: NodeJS.Timeout | null = null;
  private isPolling = false;
  private queue: Queue<NotificationJob> | null = null;
  private worker: Worker<NotificationJob> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly handler: NotificationHandler,
    config: ConfigService<WorkerEnv, true>,
  ) {
    this.pollIntervalMs = config.get('OUTBOX_POLL_INTERVAL_MS', { infer: true });
    this.redisUrl = config.get('REDIS_URL', { infer: true });
  }

  onApplicationBootstrap(): void {
    if (this.redisUrl) {
      const connection = redisConnectionFromUrl(this.redisUrl);
      this.queue = new Queue<NotificationJob>(QUEUE_NAME, {
        connection,
        defaultJobOptions: {
          attempts: MAX_ATTEMPTS,
          backoff: { type: 'exponential', delay: BASE_BACKOFF_MS },
          removeOnComplete: { age: 86_400 },
          removeOnFail: false,
        },
      });
      this.worker = new Worker<NotificationJob>(QUEUE_NAME, (job) => this.processJob(job), { connection });
      this.worker.on('failed', (job, error) => {
        this.logger.error({ err: error, eventId: job?.data.eventId, attempts: job?.attemptsMade }, 'notification job failed');
      });
      this.logger.log('outbox relay started (BullMQ mode)');
    } else {
      this.logger.warn('REDIS_URL not set: processing outbox inline (no BullMQ)');
    }
    this.timer = setInterval(() => void this.poll(), this.pollIntervalMs);
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
    }
    await this.worker?.close();
    await this.queue?.close();
  }

  private async poll(): Promise<void> {
    if (this.isPolling) {
      return;
    }
    this.isPolling = true;
    try {
      const events = await this.claimBatch();
      for (const event of events) {
        await this.dispatch(event);
      }
    } catch (error) {
      this.logger.error({ err: error }, 'outbox polling failed');
    } finally {
      this.isPolling = false;
    }
  }

  /** Reserva um lote com lease (FOR UPDATE SKIP LOCKED permite várias instâncias do worker). */
  private claimBatch(): Promise<ClaimedEvent[]> {
    return this.prisma.$queryRaw<ClaimedEvent[]>`
      UPDATE outbox_events
         SET next_attempt_at = now() + make_interval(secs => ${CLAIM_LEASE_SECONDS}),
             attempts = attempts + 1
       WHERE id IN (
             SELECT id FROM outbox_events
              WHERE processed_at IS NULL
                AND dead_lettered_at IS NULL
                AND next_attempt_at <= now()
              ORDER BY created_at, id
              LIMIT ${BATCH_SIZE}
              FOR UPDATE SKIP LOCKED)
      RETURNING id, type, payload, attempts`;
  }

  private async dispatch(event: ClaimedEvent): Promise<void> {
    try {
      if (this.queue) {
        await this.queue.add(event.type, { eventId: event.id, type: event.type, payload: event.payload }, { jobId: event.id });
      } else {
        await this.handler.handle(event.type, event.payload, new Date());
      }
      await this.prisma.outboxEvent.update({ where: { id: event.id }, data: { processedAt: new Date(), lastError: null } });
    } catch (error) {
      await this.registerFailure(event, error);
    }
  }

  private async registerFailure(event: ClaimedEvent, error: unknown): Promise<void> {
    const isExhausted = event.attempts >= MAX_ATTEMPTS;
    const backoffMs = BASE_BACKOFF_MS * 2 ** (event.attempts - 1);
    await this.prisma.outboxEvent.update({
      where: { id: event.id },
      data: {
        lastError: String(error instanceof Error ? error.message : error).slice(0, MAX_ERROR_LENGTH),
        nextAttemptAt: new Date(Date.now() + backoffMs),
        deadLetteredAt: isExhausted ? new Date() : null,
      },
    });
    this.logger.error(
      { err: error, eventId: event.id, type: event.type, attempts: event.attempts, deadLettered: isExhausted },
      'outbox event processing failed',
    );
  }

  private async processJob(job: Job<NotificationJob>): Promise<void> {
    await this.handler.handle(job.data.type, job.data.payload, new Date());
  }
}

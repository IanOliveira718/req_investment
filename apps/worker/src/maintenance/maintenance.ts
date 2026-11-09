import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { PrismaService } from '../shared/prisma.service';

const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;
const PROCESSED_OUTBOX_RETENTION_DAYS = 30;
const SESSION_RETENTION_DAYS = 30;
const MS_PER_DAY = 86_400_000;

/**
 * Expurgo periódico (dados técnicos e de sessão). Roda apenas no worker, nunca nas instâncias da API.
 * As exclusões são idempotentes, então várias instâncias do worker não causam efeito duplicado.
 */
@Injectable()
export class MaintenanceJobs implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MaintenanceJobs.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    void this.run();
    this.timer = setInterval(() => void this.run(), MAINTENANCE_INTERVAL_MS);
  }

  onApplicationShutdown(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async run(): Promise<void> {
    const now = Date.now();
    try {
      const idempotency = await this.prisma.idempotencyRecord.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
      const tokens = await this.prisma.userToken.deleteMany({ where: { expiresAt: { lt: new Date(now - MS_PER_DAY) } } });
      const sessions = await this.prisma.session.deleteMany({
        where: { expiresAt: { lt: new Date(now - SESSION_RETENTION_DAYS * MS_PER_DAY) } },
      });
      const outbox = await this.prisma.outboxEvent.deleteMany({
        where: { processedAt: { lt: new Date(now - PROCESSED_OUTBOX_RETENTION_DAYS * MS_PER_DAY) } },
      });
      this.logger.log(
        { idempotency: idempotency.count, tokens: tokens.count, sessions: sessions.count, outbox: outbox.count },
        'maintenance purge completed',
      );
    } catch (error) {
      this.logger.error({ err: error }, 'maintenance purge failed');
    }
  }
}

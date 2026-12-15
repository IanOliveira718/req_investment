import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { LocalFileStorage } from '../shared/file-storage';
import { PrismaService } from '../shared/prisma.service';

const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;
const PROCESSED_OUTBOX_RETENTION_DAYS = 30;
const SESSION_RETENTION_DAYS = 30;
const MS_PER_DAY = 86_400_000;
/** Anexos enviados e nunca vinculados a um formulário (upload abandonado). */
const ORPHAN_ATTACHMENT_RETENTION_DAYS = 2;
const ORPHAN_BATCH_SIZE = 200;

/**
 * Expurgo periódico (dados técnicos e de sessão). Roda apenas no worker, nunca nas instâncias da API.
 * As exclusões são idempotentes, então várias instâncias do worker não causam efeito duplicado.
 */
@Injectable()
export class MaintenanceJobs implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MaintenanceJobs.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: LocalFileStorage,
  ) {}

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
      const orphanAttachments = await this.purgeOrphanAttachments(now);
      this.logger.log(
        { idempotency: idempotency.count, tokens: tokens.count, sessions: sessions.count, outbox: outbox.count, orphanAttachments },
        'maintenance purge completed',
      );
    } catch (error) {
      this.logger.error({ err: error }, 'maintenance purge failed');
    }
  }

  private async purgeOrphanAttachments(now: number): Promise<number> {
    const orphans = await this.prisma.attachment.findMany({
      where: { ownerId: null, createdAt: { lt: new Date(now - ORPHAN_ATTACHMENT_RETENTION_DAYS * MS_PER_DAY) } },
      select: { id: true, storageKey: true },
      take: ORPHAN_BATCH_SIZE,
    });
    for (const orphan of orphans) {
      await this.storage.remove(orphan.storageKey);
    }
    const deleted = await this.prisma.attachment.deleteMany({ where: { id: { in: orphans.map((orphan) => orphan.id) }, ownerId: null } });
    return deleted.count;
  }
}

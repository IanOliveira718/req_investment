import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import type { WorkerEnv } from '../config/env';
import { EmailSender } from '../notifications/email.ports';
import { plainTextEmail } from '../notifications/email-templates';
import { LocalFileStorage } from '../shared/file-storage';
import { PrismaService } from '../shared/prisma.service';

const BATCH_SIZE = 10;
const CLAIM_LEASE_SECONDS = 300;
/** Falhas transitórias (SMTP fora do ar) são tentadas de novo antes de marcar a mensagem como falha. */
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_SECONDS = 120;
const MAX_ERROR_LENGTH = 500;
const TOPUP_OWNER_TYPE = 'PREPAID_CARD_TOPUP';
const TOPUP_ENTITY = 'PREPAID_CARD_TOPUP';

interface ClaimedMessage {
  id: string;
  owner_type: string;
  owner_id: string;
  recipients: string[];
  cc_recipients: string[];
  subject: string;
  body: string;
  attachment_ids: string[];
  attempts: number;
}

/**
 * Envia as mensagens agendadas pelo Financeiro na data/hora marcada (job do worker, nunca da API).
 * Reserva com FOR UPDATE SKIP LOCKED + lease: várias instâncias do worker não enviam a mesma mensagem.
 * Entrega "at-least-once": se o processo cair entre o envio e a gravação, a mensagem pode sair de novo.
 */
@Injectable()
export class ScheduledMessageDispatcher implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ScheduledMessageDispatcher.name);
  private readonly pollIntervalMs: number;
  private timer: NodeJS.Timeout | null = null;
  private isPolling = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: EmailSender,
    private readonly storage: LocalFileStorage,
    config: ConfigService<WorkerEnv, true>,
  ) {
    this.pollIntervalMs = config.get('SCHEDULED_MESSAGE_POLL_INTERVAL_MS', { infer: true });
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.poll(), this.pollIntervalMs);
  }

  onApplicationShutdown(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  async poll(): Promise<void> {
    if (this.isPolling) {
      return;
    }
    this.isPolling = true;
    try {
      for (const message of await this.claimBatch()) {
        await this.dispatch(message);
      }
    } catch (error) {
      this.logger.error({ err: error }, 'scheduled message poll failed');
    } finally {
      this.isPolling = false;
    }
  }

  private claimBatch(): Promise<ClaimedMessage[]> {
    return this.prisma.$queryRaw<ClaimedMessage[]>`
      UPDATE scheduled_messages
         SET status = 'SENDING',
             attempts = attempts + 1,
             locked_until = now() + make_interval(secs => ${CLAIM_LEASE_SECONDS}),
             updated_at = now()
       WHERE id IN (SELECT id
                      FROM scheduled_messages
                     WHERE (status = 'SCHEDULED' AND send_at <= now())
                        OR (status = 'SENDING' AND locked_until < now())
                     ORDER BY send_at
                     LIMIT ${BATCH_SIZE}
                     FOR UPDATE SKIP LOCKED)
      RETURNING id, owner_type, owner_id, recipients, cc_recipients, subject, body, attachment_ids, attempts`;
  }

  private async dispatch(message: ClaimedMessage): Promise<void> {
    try {
      const attachments = await this.prisma.attachment.findMany({
        where: { id: { in: message.attachment_ids } },
        select: { fileName: true, contentType: true, storageKey: true },
      });
      const [firstRecipient, ...otherRecipients] = message.recipients;
      if (!firstRecipient) {
        throw new Error('Scheduled message without recipients');
      }
      await this.sender.send({
        to: { name: '', email: firstRecipient },
        extraTo: otherRecipients,
        cc: message.cc_recipients,
        subject: message.subject,
        ...plainTextEmail(message.body),
        template: 'prepaid-card-topup.scheduled-message',
        attachments: await Promise.all(
          attachments.map(async (attachment) => ({
            fileName: attachment.fileName,
            contentType: attachment.contentType,
            content: await this.storage.read(attachment.storageKey),
          })),
        ),
      });
      await this.markSent(message);
      this.logger.log({ messageId: message.id, ownerId: message.owner_id }, 'scheduled message sent');
    } catch (error) {
      await this.markFailed(message, error);
    }
  }

  private async markSent(message: ClaimedMessage): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.scheduledMessage.update({
        where: { id: message.id },
        data: { status: 'SENT', sentAt: new Date(), lockedUntil: null, lastError: null },
      });
      if (message.owner_type !== TOPUP_OWNER_TYPE) {
        return;
      }
      await tx.auditLog.create({ data: { entityType: TOPUP_ENTITY, entityId: message.owner_id, action: 'prepaid-card-topup.message-sent', actorId: null } });
      const completed = await tx.prepaidCardTopup.updateMany({
        where: { id: message.owner_id, status: 'TOPUP_SCHEDULED' },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
      if (completed.count > 0) {
        await tx.auditLog.create({
          data: {
            entityType: TOPUP_ENTITY,
            entityId: message.owner_id,
            action: 'prepaid-card-topup.completed',
            actorId: null,
            changes: [{ field: 'status', label: 'Status', before: 'Recarga efetuada – envio agendado', after: 'Concluída' }],
          },
        });
        await tx.outboxEvent.create({
          data: { type: 'prepaid-card-topup.completed', payload: { topupId: message.owner_id, actorId: null } },
        });
      }
    });
  }

  private async markFailed(message: ClaimedMessage, error: unknown): Promise<void> {
    const reason = (error instanceof Error ? error.message : String(error)).slice(0, MAX_ERROR_LENGTH);
    const isFinal = message.attempts >= MAX_ATTEMPTS;
    this.logger.error({ err: error, messageId: message.id, attempts: message.attempts, isFinal }, 'scheduled message failed');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.scheduledMessage.update({
          where: { id: message.id },
          data: isFinal
            ? { status: 'FAILED', lockedUntil: null, lastError: reason }
            : { status: 'SCHEDULED', lockedUntil: null, lastError: reason, sendAt: new Date(Date.now() + RETRY_DELAY_SECONDS * 1000) },
        });
        if (!isFinal || message.owner_type !== TOPUP_OWNER_TYPE) {
          return;
        }
        await tx.auditLog.create({
          data: {
            entityType: TOPUP_ENTITY,
            entityId: message.owner_id,
            action: 'prepaid-card-topup.message-failed',
            actorId: null,
            comment: `Falha após ${message.attempts} tentativas: ${reason}`,
          },
        });
        await tx.outboxEvent.create({
          data: {
            type: 'prepaid-card-topup.message-failed',
            payload: { topupId: message.owner_id, actorId: null } as Prisma.InputJsonValue,
          },
        });
      });
    } catch (persistError) {
      // A lease expira e a mensagem volta a ser reservada: o erro não se perde.
      this.logger.error({ err: persistError, messageId: message.id }, 'failed to record scheduled message failure');
    }
  }
}

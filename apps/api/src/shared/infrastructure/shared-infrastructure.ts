import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TransactionHost } from '@nestjs-cls/transactional';
import { ClsService } from 'nestjs-cls';
import { context, propagation } from '@opentelemetry/api';
import { Clock } from '../domain/clock';
import { AuditEntry, AuditTrail, Outbox, OutboxMessage, RequestMetadata } from '../application/ports';
import type { PrismaTxHost } from './prisma.service';

export const CLS_IP_ADDRESS = 'ipAddress';

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}

@Injectable()
export class PrismaAuditTrail extends AuditTrail {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  async record(entry: AuditEntry): Promise<void> {
    await (this.txHost as PrismaTxHost).tx.auditLog.create({
      data: {
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        actorId: entry.actorId,
        changes: entry.changes?.length ? (entry.changes as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
        comment: entry.comment ?? null,
        ipAddress: entry.ipAddress ?? null,
      },
    });
  }
}

@Injectable()
export class PrismaOutbox extends Outbox {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  async add(message: OutboxMessage): Promise<void> {
    // Propaga o contexto W3C (traceparent) para o worker continuar o mesmo trace.
    const carrier: Record<string, string> = {};
    propagation.inject(context.active(), carrier);
    await (this.txHost as PrismaTxHost).tx.outboxEvent.create({
      data: {
        type: message.type,
        payload: message.payload as Prisma.InputJsonValue,
        traceparent: carrier['traceparent'] ?? null,
      },
    });
  }
}

@Injectable()
export class ClsRequestMetadata extends RequestMetadata {
  constructor(private readonly cls: ClsService) {
    super();
  }

  ipAddress(): string | null {
    return this.cls.isActive() ? (this.cls.get<string | undefined>(CLS_IP_ADDRESS) ?? null) : null;
  }
}

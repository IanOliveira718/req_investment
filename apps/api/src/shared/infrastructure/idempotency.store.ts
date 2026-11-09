import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IdempotencyOutcome, IdempotencyStore } from '../application/idempotency-store';
import { PrismaService } from './prisma.service';

const PRISMA_UNIQUE_VIOLATION = 'P2002';

/** Armazena chaves de idempotência na tabela `idempotency_records` (funciona sem Redis). */
@Injectable()
export class PrismaIdempotencyStore extends IdempotencyStore {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async begin(input: {
    userId: string;
    key: string;
    requestHash: string;
    now: Date;
    expiresAt: Date;
  }): Promise<IdempotencyOutcome> {
    await this.prisma.idempotencyRecord.deleteMany({
      where: { userId: input.userId, key: input.key, expiresAt: { lte: input.now } },
    });
    try {
      await this.prisma.idempotencyRecord.create({
        data: { userId: input.userId, key: input.key, requestHash: input.requestHash, expiresAt: input.expiresAt },
      });
      return { state: 'new' };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === PRISMA_UNIQUE_VIOLATION)) {
        throw error;
      }
    }
    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: { userId_key: { userId: input.userId, key: input.key } },
    });
    if (!existing) {
      return { state: 'in-progress' };
    }
    if (existing.requestHash !== input.requestHash) {
      return { state: 'mismatch' };
    }
    if (existing.responseStatus === null) {
      return { state: 'in-progress' };
    }
    return { state: 'replay', status: existing.responseStatus, body: existing.responseBody };
  }

  async complete(input: { userId: string; key: string; status: number; body: unknown }): Promise<void> {
    await this.prisma.idempotencyRecord.update({
      where: { userId_key: { userId: input.userId, key: input.key } },
      data: {
        responseStatus: input.status,
        responseBody: (input.body ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      },
    });
  }

  /** Libera a chave quando a operação falha, permitindo nova tentativa. */
  async release(input: { userId: string; key: string }): Promise<void> {
    await this.prisma.idempotencyRecord.deleteMany({ where: { userId: input.userId, key: input.key } });
  }
}

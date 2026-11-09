import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { CONTROLADORIA_KEY, formatRequestCode } from './request-format';
import { PrismaService } from '../shared/prisma.service';
import type { RequestSummary } from './email-templates';

export interface Recipient {
  id: string;
  name: string;
  email: string;
}

const TOKEN_BYTES = 32;

/** Consultas de destinatários e dados de resumo usados pelos e-mails (somente usuários ativos). */
@Injectable()
export class NotificationDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async requestSummary(requestId: string): Promise<{ summary: RequestSummary; requester: Recipient } | null> {
    const row = await this.prisma.investmentRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        seq: true,
        status: true,
        createdAt: true,
        isInBudget2026: true,
        spendEstimate: true,
        currentSpendEstimate: true,
        requester: { select: { id: true, name: true, email: true, isActive: true } },
        area: { select: { name: true } },
        costCenter: { select: { code: true, name: true } },
      },
    });
    if (!row) {
      return null;
    }
    const amount = row.isInBudget2026 ? row.currentSpendEstimate : row.spendEstimate;
    return {
      summary: {
        id: row.id,
        code: formatRequestCode(row.seq, row.createdAt),
        status: row.status,
        requesterName: row.requester.name,
        areaName: row.area.name,
        costCenter: `${row.costCenter.code} — ${row.costCenter.name}`,
        estimatedAmount: amount ? amount.toFixed(2) : '0.00',
        isInBudget2026: row.isInBudget2026,
      },
      requester: row.requester,
    };
  }

  areaMembers(areaIds: readonly string[]): Promise<Array<Recipient & { areaId: string; areaName: string }>> {
    return this.prisma.areaMember
      .findMany({
        where: { areaId: { in: [...areaIds] }, user: { isActive: true } },
        select: { area: { select: { id: true, name: true } }, user: { select: { id: true, name: true, email: true } } },
      })
      .then((rows) => rows.map((row) => ({ ...row.user, areaId: row.area.id, areaName: row.area.name })));
  }

  async controladoriaMembers(): Promise<Recipient[]> {
    const rows = await this.prisma.areaMember.findMany({
      where: { area: { systemKey: CONTROLADORIA_KEY }, user: { isActive: true } },
      select: { user: { select: { id: true, name: true, email: true } } },
    });
    return rows.map((row) => row.user);
  }

  async areaNames(areaIds: readonly string[]): Promise<string[]> {
    const rows = await this.prisma.area.findMany({ where: { id: { in: [...areaIds] } }, select: { name: true } });
    return rows.map((row) => row.name);
  }

  async areaName(areaId: string): Promise<string> {
    return (await this.prisma.area.findUnique({ where: { id: areaId }, select: { name: true } }))?.name ?? 'Área';
  }

  async userName(userId: string | null): Promise<string | null> {
    if (!userId) {
      return null;
    }
    return (await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? null;
  }

  async areaStepProgress(requestId: string): Promise<{ approved: number; total: number }> {
    const steps = await this.prisma.approvalStep.findMany({
      where: { requestId, stage: 'AREA' },
      select: { status: true },
    });
    return { approved: steps.filter((step) => step.status === 'APPROVED').length, total: steps.length };
  }

  activeUser(userId: string): Promise<(Recipient & { hasPassword: boolean }) | null> {
    return this.prisma.user
      .findFirst({ where: { id: userId, isActive: true }, select: { id: true, name: true, email: true, passwordHash: true } })
      .then((row) => (row ? { id: row.id, name: row.name, email: row.email, hasPassword: row.passwordHash !== null } : null));
  }

  /**
   * Gera o token de definição de senha aqui, para que o valor em claro nunca seja persistido:
   * só o hash SHA-256 vai para o banco; o token segue apenas no link do e-mail.
   */
  async issuePasswordToken(userId: string, purpose: 'INVITE' | 'PASSWORD_RESET', expiresAt: Date): Promise<string> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    await this.prisma.userToken.create({
      data: { userId, purpose, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt },
    });
    return token;
  }
}

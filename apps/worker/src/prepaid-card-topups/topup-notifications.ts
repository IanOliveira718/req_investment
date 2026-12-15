import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Money } from '@reqinv/br-utils';
import { formatTopupCode, TOPUP_STATUS_LABELS, type SystemAreaKey } from '@reqinv/contracts';
import { z } from 'zod';
import type { WorkerEnv } from '../config/env';
import { EmailSender } from '../notifications/email.ports';
import { portalNotificationEmail, RenderedEmail } from '../notifications/email-templates';
import type { Recipient } from '../notifications/notification-directory';
import { PrismaService } from '../shared/prisma.service';

export const TOPUP_EVENT_PREFIX = 'prepaid-card-topup.';

const topupEventSchema = z.object({
  topupId: z.uuid(),
  actorId: z.uuid().nullable(),
  comment: z.string().nullable().optional(),
  origin: z.enum(['ACCOUNTING', 'FISCAL']).optional(),
  rejectedCount: z.number().int().optional(),
  byAdmin: z.boolean().optional(),
  error: z.string().optional(),
});
type TopupEventPayload = z.infer<typeof topupEventSchema>;

interface TopupContext {
  id: string;
  code: string;
  requester: Recipient & { isActive: boolean };
  rows: Array<[string, string]>;
  url: string;
}

/**
 * E-mails do fluxo de recarga de cartão pré-pago:
 * avisa a área quando a solicitação entra na fila dela e o solicitante na devolução e na conclusão.
 */
@Injectable()
export class TopupNotificationHandler {
  private readonly logger = new Logger(TopupNotificationHandler.name);
  private readonly baseUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: EmailSender,
    config: ConfigService<WorkerEnv, true>,
  ) {
    this.baseUrl = config.get('APP_BASE_URL', { infer: true }).replace(/\/$/, '');
  }

  async handle(type: string, rawPayload: unknown): Promise<void> {
    const payload = topupEventSchema.parse(rawPayload);
    const topup = await this.context(payload.topupId);
    if (!topup) {
      this.logger.warn({ topupId: payload.topupId, type }, 'topup not found for notification; skipping');
      return;
    }
    const actorName = payload.actorId ? await this.userName(payload.actorId) : null;
    const comment = payload.comment ? { author: actorName, text: payload.comment } : null;
    const email = (recipient: Recipient, event: string, headline: string, paragraphs: string[]) =>
      this.send(recipient, type, portalNotificationEmail({
        recipientName: recipient.name,
        code: topup.code,
        event,
        headline,
        paragraphs,
        rows: topup.rows,
        comment,
        action: { label: 'Abrir solicitação', url: topup.url },
      }));
    const toArea = async (role: SystemAreaKey, event: string, headline: string, paragraphs: string[]) => {
      for (const member of await this.areaMembers(role, [payload.actorId, topup.requester.id])) {
        await email(member, event, headline, paragraphs);
      }
    };
    const toRequester = async (event: string, headline: string, paragraphs: string[]) => {
      if (topup.requester.isActive) {
        await email(topup.requester, event, headline, paragraphs);
      }
    };

    switch (type) {
      case 'prepaid-card-topup.submitted':
        await toArea('CONTABIL', 'Aguardando lançamento contábil', 'Solicitação de recarga aguardando o Contábil', [
          `${topup.requester.name} enviou uma solicitação de recarga de cartão pré-pago.`,
          'Informe conta contábil e centro de custo de cada nota e o lançamento no Protheus, ou devolva com o motivo.',
        ]);
        return;
      case 'prepaid-card-topup.accounting-concluded':
        await toArea('FISCAL', 'Aguardando análise fiscal', 'Solicitação de recarga aguardando o Fiscal', [
          'O Contábil concluiu o lançamento. Aceite ou rejeite cada nota e confirme o cadastro dos fornecedores.',
        ]);
        return;
      case 'prepaid-card-topup.returned':
        await this.handleReturned(payload, toRequester, toArea);
        return;
      case 'prepaid-card-topup.fiscal-concluded':
        if ((payload.rejectedCount ?? 0) === 0) {
          await toArea('FINANCEIRO', 'Aguardando recarga', 'Solicitação de recarga aguardando o Financeiro', [
            'Todas as notas foram aceitas pelo Fiscal. Efetue a recarga, anexe o comprovante e agende a mensagem.',
          ]);
        }
        return;
      case 'prepaid-card-topup.canceled':
        if (payload.byAdmin) {
          await toRequester('Cancelada', 'Sua solicitação de recarga foi cancelada', ['Um administrador cancelou a solicitação.']);
        }
        return;
      case 'prepaid-card-topup.completed':
        await toRequester('Concluída', 'Sua solicitação de recarga foi concluída', [
          'A recarga foi efetuada e a mensagem com o comprovante foi enviada.',
        ]);
        return;
      case 'prepaid-card-topup.message-failed':
        await toArea('FINANCEIRO', 'Falha no envio da mensagem', 'A mensagem da recarga não foi enviada', [
          'O envio agendado falhou. Confira os destinatários, ajuste e reagende a mensagem na solicitação.',
        ]);
        return;
      default:
        // Eventos só de LOG (sem e-mail) não chegam ao outbox; outro tipo aqui é erro de programação.
        throw new Error(`Unknown prepaid card topup event: ${type}`);
    }
  }

  private async handleReturned(
    payload: TopupEventPayload,
    toRequester: (event: string, headline: string, paragraphs: string[]) => Promise<void>,
    toArea: (role: SystemAreaKey, event: string, headline: string, paragraphs: string[]) => Promise<void>,
  ): Promise<void> {
    const isFiscal = payload.origin === 'FISCAL';
    await toRequester('Devolvida ao solicitante', 'Sua solicitação de recarga foi devolvida', [
      isFiscal
        ? 'O Fiscal rejeitou uma ou mais notas. Corrija ou remova somente as notas rejeitadas e reenvie; as notas aceitas ficam travadas.'
        : 'O Contábil devolveu a solicitação. Ajuste conforme o motivo abaixo e reenvie.',
    ]);
    if (isFiscal) {
      await toArea('CONTABIL', 'Notas rejeitadas pelo Fiscal', 'O Fiscal rejeitou notas de uma solicitação de recarga', [
        'A solicitação voltou ao solicitante. Quando ele reenviar, só as notas alteradas passam de novo pelo Contábil.',
      ]);
    }
  }

  private async context(topupId: string): Promise<TopupContext | null> {
    const row = await this.prisma.prepaidCardTopup.findUnique({
      where: { id: topupId },
      select: {
        id: true,
        seq: true,
        status: true,
        createdAt: true,
        cardIssuer: true,
        cardLastDigits: true,
        holderName: true,
        requestedAmount: true,
        requester: { select: { id: true, name: true, email: true, isActive: true } },
        _count: { select: { expenses: true } },
      },
    });
    if (!row) {
      return null;
    }
    const code = formatTopupCode(row.seq, row.createdAt);
    return {
      id: row.id,
      code,
      requester: row.requester,
      url: `${this.baseUrl}/recargas-cartao/${row.id}`,
      rows: [
        ['Número', code],
        ['Solicitante', row.requester.name],
        ['Portador', row.holderName ?? '—'],
        ['Cartão', `${row.cardIssuer ?? ''} final ${row.cardLastDigits ?? '—'}`.trim()],
        ['Valor solicitado', row.requestedAmount ? Money.fromDecimalString(row.requestedAmount.toFixed(2)).formatBrl() : '—'],
        ['Notas', String(row._count.expenses)],
        ['Status', TOPUP_STATUS_LABELS[row.status]],
      ],
    };
  }

  private async areaMembers(role: SystemAreaKey, excludedIds: Array<string | null>): Promise<Recipient[]> {
    const rows = await this.prisma.areaMember.findMany({
      where: { area: { systemKey: role, isActive: true }, user: { isActive: true } },
      select: { user: { select: { id: true, name: true, email: true } } },
    });
    return rows.map((row) => row.user).filter((user) => !excludedIds.includes(user.id));
  }

  private async userName(userId: string): Promise<string | null> {
    return (await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? null;
  }

  private send(recipient: Recipient, template: string, email: RenderedEmail): Promise<void> {
    return this.sender.send({ to: { name: recipient.name, email: recipient.email }, template, ...email });
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { WorkerEnv } from '../config/env';
import { EmailSender } from './email.ports';
import { EmailTemplates, RenderedEmail, TemplateContext } from './email-templates';
import { NotificationDirectory, Recipient } from './notification-directory';
import { TOPUP_EVENT_PREFIX, TopupNotificationHandler } from '../prepaid-card-topups/topup-notifications';

const INVITE_TTL_HOURS = 72;
const RESET_TTL_MINUTES = 30;
const MS_PER_MINUTE = 60_000;

const requestEventSchema = z.object({
  requestId: z.uuid(),
  actorId: z.uuid(),
  comment: z.string().nullable().optional(),
  areaId: z.uuid().optional(),
  nextAreaIds: z.array(z.uuid()).optional(),
  changes: z
    .array(z.object({ field: z.string(), label: z.string(), before: z.string().nullable(), after: z.string().nullable() }))
    .optional(),
});
type RequestEventPayload = z.infer<typeof requestEventSchema>;

const passwordSetupSchema = z.object({
  userId: z.uuid(),
  purpose: z.enum(['INVITE', 'PASSWORD_RESET']),
});

export class UnknownEventTypeError extends Error {
  constructor(type: string) {
    super(`Unknown outbox event type: ${type}`);
  }
}

/**
 * Decide quem recebe cada e-mail a partir dos eventos do outbox.
 * Idempotência: cada evento é processado uma vez (processedAt/jobId); envio é "at-least-once".
 */
@Injectable()
export class NotificationHandler {
  private readonly logger = new Logger(NotificationHandler.name);
  private readonly baseUrl: string;

  constructor(
    private readonly directory: NotificationDirectory,
    private readonly sender: EmailSender,
    private readonly topupNotifications: TopupNotificationHandler,
    config: ConfigService<WorkerEnv, true>,
  ) {
    this.baseUrl = config.get('APP_BASE_URL', { infer: true }).replace(/\/$/, '');
  }

  async handle(type: string, rawPayload: unknown, now: Date): Promise<void> {
    if (type === 'identity.password-setup-requested') {
      await this.handlePasswordSetup(passwordSetupSchema.parse(rawPayload), now);
      return;
    }
    if (type.startsWith(TOPUP_EVENT_PREFIX)) {
      await this.topupNotifications.handle(type, rawPayload);
      return;
    }
    if (!type.startsWith('investment-request.')) {
      throw new UnknownEventTypeError(type);
    }
    const payload = requestEventSchema.parse(rawPayload);
    const found = await this.directory.requestSummary(payload.requestId);
    if (!found) {
      this.logger.warn({ requestId: payload.requestId, type }, 'request not found for notification; skipping');
      return;
    }
    const { summary, requester } = found;
    const requestUrl = `${this.baseUrl}/solicitacoes/${summary.id}`;
    const context = (recipient: Recipient): TemplateContext => ({
      recipientName: recipient.name,
      summary,
      requestUrl,
      approvalsUrl: `${this.baseUrl}/aprovacoes`,
    });
    const actorName = await this.directory.userName(payload.actorId);
    const comment = payload.comment ?? null;
    const notActor = (recipients: Recipient[]) => recipients.filter((recipient) => recipient.id !== payload.actorId);

    switch (type) {
      case 'investment-request.created': {
        await this.send(requester, type, EmailTemplates.createdForRequester(context(requester)));
        for (const member of notActor(await this.directory.controladoriaMembers())) {
          await this.send(member, type, EmailTemplates.createdForControladoria(context(member)));
        }
        return;
      }
      case 'investment-request.updated': {
        await this.send(
          requester,
          type,
          EmailTemplates.updatedForRequester({ ...context(requester), actorName, changes: payload.changes ?? [] }),
        );
        return;
      }
      case 'investment-request.controladoria-approved': {
        await this.handleControladoriaApproved(payload, requester, context, actorName);
        return;
      }
      case 'investment-request.area-approved': {
        const areaName = await this.directory.areaName(payload.areaId ?? '');
        const progress = await this.directory.areaStepProgress(summary.id);
        await this.send(
          requester,
          type,
          EmailTemplates.areaApprovedForRequester({
            ...context(requester),
            areaName,
            approvedCount: progress.approved,
            totalCount: progress.total,
            comment,
            actorName,
          }),
        );
        return;
      }
      case 'investment-request.rejected': {
        const areaName = await this.directory.areaName(payload.areaId ?? '');
        const recipients = uniqueRecipients([requester, ...notActor(await this.directory.controladoriaMembers())]);
        for (const recipient of recipients) {
          await this.send(recipient, type, EmailTemplates.rejected({ ...context(recipient), areaName, actorName, comment }));
        }
        return;
      }
      case 'investment-request.approved': {
        const recipients = uniqueRecipients([requester, ...(await this.directory.controladoriaMembers())]);
        for (const recipient of recipients) {
          await this.send(recipient, type, EmailTemplates.approved(context(recipient)));
        }
        return;
      }
      case 'investment-request.canceled': {
        for (const member of notActor(await this.directory.controladoriaMembers())) {
          await this.send(member, type, EmailTemplates.canceled({ ...context(member), comment }));
        }
        return;
      }
      default:
        throw new UnknownEventTypeError(type);
    }
  }

  private async handleControladoriaApproved(
    payload: RequestEventPayload,
    requester: Recipient,
    context: (recipient: Recipient) => TemplateContext,
    actorName: string | null,
  ): Promise<void> {
    const nextAreaIds = payload.nextAreaIds ?? [];
    if (nextAreaIds.length === 0) {
      // Sem validações: o evento "approved" (emitido junto) avisa o solicitante.
      return;
    }
    const type = 'investment-request.controladoria-approved';
    await this.send(
      requester,
      type,
      EmailTemplates.controladoriaApprovedForRequester({
        ...context(requester),
        nextAreaNames: await this.directory.areaNames(nextAreaIds),
        comment: payload.comment ?? null,
        actorName,
      }),
    );
    const members = await this.directory.areaMembers(nextAreaIds);
    for (const member of members.filter((candidate) => candidate.id !== requester.id)) {
      await this.send(member, `${type}.area`, EmailTemplates.actionRequiredForArea({ ...context(member), areaName: member.areaName }));
    }
  }

  private async handlePasswordSetup(payload: z.infer<typeof passwordSetupSchema>, now: Date): Promise<void> {
    const user = await this.directory.activeUser(payload.userId);
    if (!user) {
      return;
    }
    const isInvite = payload.purpose === 'INVITE';
    const ttlMinutes = isInvite ? INVITE_TTL_HOURS * 60 : RESET_TTL_MINUTES;
    const token = await this.directory.issuePasswordToken(
      user.id,
      payload.purpose,
      new Date(now.getTime() + ttlMinutes * MS_PER_MINUTE),
    );
    await this.send(
      user,
      `identity.${payload.purpose.toLowerCase()}`,
      EmailTemplates.passwordSetup({
        recipientName: user.name,
        purpose: payload.purpose,
        url: `${this.baseUrl}/definir-senha#token=${encodeURIComponent(token)}`,
        expiresInLabel: isInvite ? `${INVITE_TTL_HOURS} horas` : `${RESET_TTL_MINUTES} minutos`,
      }),
    );
  }

  private send(recipient: Recipient, template: string, email: RenderedEmail): Promise<void> {
    return this.sender.send({ to: { name: recipient.name, email: recipient.email }, template, ...email });
  }
}

function uniqueRecipients(recipients: Recipient[]): Recipient[] {
  return [...new Map(recipients.map((recipient) => [recipient.id, recipient])).values()];
}

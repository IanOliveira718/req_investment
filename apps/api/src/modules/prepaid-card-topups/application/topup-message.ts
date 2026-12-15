import type { FieldChange, ScheduledMessageRequest } from '@reqinv/contracts';
import { onlyChanged } from '../../../shared/application/field-changes';
import { TopupValidationError } from '../domain/prepaid-card-topup.errors';
import type { ScheduledMessageState } from '../domain/prepaid-card-topup.ports';

/** Configuração da mensagem de recarga (domínios permitidos nos destinatários; vazio = qualquer). */
export class TopupMessageSettings {
  constructor(readonly allowedRecipientDomains: string[]) {}
}

const sendAtFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

function normalizeEmails(emails: string[]): string[] {
  return [...new Set(emails.map((email) => email.trim().toLowerCase()))];
}

export function assertAllowedRecipients(request: ScheduledMessageRequest, settings: TopupMessageSettings): void {
  if (settings.allowedRecipientDomains.length === 0) {
    return;
  }
  const blocked = [...request.to, ...request.cc].find((email) => {
    const domain = email.split('@').at(-1)?.toLowerCase() ?? '';
    return !settings.allowedRecipientDomains.includes(domain);
  });
  if (blocked) {
    throw new TopupValidationError('recipient-domain', `O destinatário ${blocked} não pertence a um domínio permitido`);
  }
}

export function toMessageState(
  request: ScheduledMessageRequest,
  base: { id: string | null; ownerId: string; attachmentIds: string[]; createdById: string },
): ScheduledMessageState {
  return {
    ...base,
    status: 'SCHEDULED',
    sendAt: new Date(request.sendAt),
    to: normalizeEmails(request.to),
    cc: normalizeEmails(request.cc),
    subject: request.subject,
    body: request.body,
  };
}

function flat(message: ScheduledMessageState | null): Record<string, [string, string | null]> {
  return {
    status: ['Situação da mensagem', message ? message.status : null],
    sendAt: ['Envio agendado para', message ? sendAtFormatter.format(message.sendAt) : null],
    to: ['Destinatários', message ? message.to.join(', ') : null],
    cc: ['Cópia', message?.cc.length ? message.cc.join(', ') : null],
    subject: ['Assunto', message ? message.subject : null],
    body: ['Texto da mensagem', message ? message.body : null],
  };
}

const MESSAGE_STATUS_LABELS: Record<ScheduledMessageState['status'], string> = {
  SCHEDULED: 'Agendada',
  SENDING: 'Enviando',
  SENT: 'Enviada',
  FAILED: 'Falha no envio',
  CANCELED: 'Cancelada',
};

/** Mudanças da mensagem agendada para o LOG. */
export function describeMessageChanges(before: ScheduledMessageState | null, after: ScheduledMessageState): FieldChange[] {
  const previous = flat(before);
  const current = flat(after);
  return onlyChanged(
    Object.entries(current).map(([field, [label, value]]) => {
      const beforeValue = previous[field]?.[1] ?? null;
      const isStatus = field === 'status';
      return {
        field: `message.${field}`,
        label,
        before: isStatus && beforeValue ? MESSAGE_STATUS_LABELS[beforeValue as ScheduledMessageState['status']] : beforeValue,
        after: isStatus && value ? MESSAGE_STATUS_LABELS[value as ScheduledMessageState['status']] : value,
      };
    }),
  );
}

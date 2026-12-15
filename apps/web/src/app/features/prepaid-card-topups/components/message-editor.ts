import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { form, FormField, validateStandardSchema } from '@angular/forms/signals';
import { scheduledMessageSchema } from '@reqinv/contracts';
import { z } from 'zod';
import { applyContractLimits } from '../../../shared/forms/contract-limits';
import { FormFieldShell } from '../../../shared/forms/form-field';

/** Rascunho da mensagem agendada no formato da tela (destinatários como texto separado por vírgula). */
export interface MessageDraft {
  /** Valor do input datetime-local (horário do navegador). */
  sendAtLocal: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Date → "AAAA-MM-DDTHH:mm" no horário local do navegador (formato do datetime-local). */
export function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function splitEmails(text: string): string[] {
  return text
    .split(/[,;\s]+/)
    .map((email) => email.trim())
    .filter(Boolean);
}

/** Converte o rascunho no corpo da API (sendAt em ISO com fuso). */
export function toMessageRequest(draft: MessageDraft): { sendAt: string; to: string[]; cc: string[]; subject: string; body: string } {
  const date = new Date(draft.sendAtLocal);
  return {
    sendAt: Number.isNaN(date.getTime()) ? '' : date.toISOString(),
    to: splitEmails(draft.to),
    cc: splitEmails(draft.cc),
    subject: draft.subject,
    body: draft.body,
  };
}

/** Destinatários digitados como texto ("a@x.com, b@y.com") validados com a mesma regra do contrato. */
const recipientsSchema = (list: z.ZodType<string[], string[]>) =>
  z.string().superRefine((text, context) => {
    const result = list.safeParse(splitEmails(text));
    // Uma mensagem por problema (ex.: "E-mail inválido"), sem repetir a mesma para cada endereço.
    const messages = new Set(result.error?.issues.map((issue) => issue.message) ?? []);
    messages.forEach((message) => context.addIssue({ code: 'custom', message }));
  });

/** Campos da mensagem ao solicitante/portador (data/hora, destinatários, cópia, assunto e texto). */
@Component({
  selector: 'app-message-editor',
  imports: [FormField, FormFieldShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="form-grid">
      <app-form-field class="col-4" label="Enviar em" required>
        <input [id]="prefix() + '-sendAt'" type="datetime-local" [formField]="messageForm.sendAtLocal" />
      </app-form-field>
      <app-form-field class="col-8" label="Destinatários" required hint="Separe os e-mails por vírgula. Padrão: solicitante e portador.">
        <input [id]="prefix() + '-to'" type="text" autocomplete="off" placeholder="nome@empresa.com.br, outro@empresa.com.br" [formField]="messageForm.to" />
      </app-form-field>
      <app-form-field class="col-12" label="Cópia (opcional)">
        <input [id]="prefix() + '-cc'" type="text" autocomplete="off" placeholder="nome@empresa.com.br" [formField]="messageForm.cc" />
      </app-form-field>
      <app-form-field class="col-12" label="Assunto" required>
        <input [id]="prefix() + '-subject'" type="text" autocomplete="off" [formField]="messageForm.subject" (input)="edited.set(true)" />
      </app-form-field>
      <app-form-field class="col-12" label="Mensagem" required hint="Os comprovantes da recarga vão anexados à mensagem.">
        <textarea [id]="prefix() + '-body'" [formField]="messageForm.body" (input)="edited.set(true)"></textarea>
      </app-form-field>
    </div>
  `,
  styles: `textarea { min-height: 160px; }`,
})
export class MessageEditor {
  readonly draft = model.required<MessageDraft>();
  readonly prefix = input('message');
  readonly edited = model(false);

  protected readonly messageForm = form(this.draft, (path) => {
    const { shape } = scheduledMessageSchema;
    applyContractLimits(path, scheduledMessageSchema);
    validateStandardSchema(path.to, recipientsSchema(shape.to));
    validateStandardSchema(path.cc, recipientsSchema(shape.cc));
    validateStandardSchema(path.subject, shape.subject);
    validateStandardSchema(path.body, shape.body);
  });
}

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { createTransport, Transporter } from 'nodemailer';
import type { WorkerEnv } from '../config/env';
import { EmailMessage, EmailSender } from './email.ports';

const SMTP_TIMEOUT_MS = 10_000;

/** Envio real via SMTP (em dev, Mailpit do docker-compose). */
@Injectable()
export class SmtpEmailSender extends EmailSender {
  private readonly logger = new Logger(SmtpEmailSender.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService<WorkerEnv, true>) {
    super();
    const user = config.get('SMTP_USER', { infer: true });
    this.from = config.get('EMAIL_FROM', { infer: true });
    this.transporter = createTransport({
      host: config.get('SMTP_HOST', { infer: true }),
      port: config.get('SMTP_PORT', { infer: true }),
      secure: config.get('SMTP_SECURE', { infer: true }),
      auth: user ? { user, pass: config.get('SMTP_PASSWORD', { infer: true }) } : undefined,
      connectionTimeout: SMTP_TIMEOUT_MS,
      greetingTimeout: SMTP_TIMEOUT_MS,
      socketTimeout: SMTP_TIMEOUT_MS,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    const info = await this.transporter.sendMail({
      from: this.from,
      to: [{ name: message.to.name, address: message.to.email }, ...(message.extraTo ?? [])],
      cc: message.cc?.length ? message.cc : undefined,
      subject: message.subject,
      html: message.html,
      text: message.text,
      attachments: message.attachments?.map((attachment) => ({
        filename: attachment.fileName,
        contentType: attachment.contentType,
        content: attachment.content,
      })),
    });
    this.logger.log({ template: message.template, messageId: info.messageId }, 'email sent');
  }
}

/**
 * Mock (EMAIL_DRIVER=mock): grava cada e-mail como HTML em EMAIL_MOCK_DIR para conferência local.
 * Não chama nenhum serviço externo.
 */
@Injectable()
export class FileSystemEmailSender extends EmailSender {
  private readonly logger = new Logger(FileSystemEmailSender.name);
  private readonly directory: string;

  constructor(config: ConfigService<WorkerEnv, true>) {
    super();
    this.directory = resolve(config.get('EMAIL_MOCK_DIR', { infer: true }));
  }

  async send(message: EmailMessage): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const id = `${new Date().toISOString().replace(/[:.]/g, '-')}_${message.template}_${randomUUID().slice(0, 8)}`;
    const extraTo = message.extraTo?.length ? `, ${message.extraTo.join(', ')}` : '';
    const cc = message.cc?.length ? ` | Cc: ${message.cc.join(', ')}` : '';
    const files = message.attachments?.length
      ? ` | Anexos: ${message.attachments.map((attachment) => `${attachment.fileName} (${attachment.content.length} bytes)`).join(', ')}`
      : '';
    const header = `<!-- To: ${message.to.name} <${message.to.email}>${extraTo}${cc} | Subject: ${message.subject}${files} -->\n`;
    await writeFile(join(this.directory, `${id}.html`), header + message.html, 'utf8');
    this.logger.log({ template: message.template, mockId: id }, 'email mocked (written to disk)');
  }
}

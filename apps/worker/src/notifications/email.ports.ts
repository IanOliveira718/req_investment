export interface EmailMessage {
  to: { name: string; email: string };
  subject: string;
  html: string;
  text: string;
  /** Identificador para log (nunca o e-mail do destinatário). */
  template: string;
}

/** Port de envio de e-mail. Implementações: SMTP (produção/Mailpit) e mock (arquivos locais). */
export abstract class EmailSender {
  abstract send(message: EmailMessage): Promise<void>;
}

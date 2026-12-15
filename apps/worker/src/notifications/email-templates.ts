import { Money } from '@reqinv/br-utils';
import { FieldChange, INVESTMENT_REQUEST_STATUS_LABELS, InvestmentRequestStatus } from '@reqinv/contracts';

const SYSTEM_NAME = 'Portal de Controladoria e Financeiro';
const BRAND_COLOR = '#0f4c81';

export interface RequestSummary {
  id: string;
  code: string;
  status: InvestmentRequestStatus;
  requesterName: string;
  areaName: string;
  costCenter: string;
  estimatedAmount: string;
  isInBudget2026: boolean;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAmount(decimal: string): string {
  return Money.fromDecimalString(decimal).formatBrl();
}

interface LayoutInput {
  recipientName: string;
  headline: string;
  paragraphs: string[];
  summary?: RequestSummary;
  /** Resumo livre (formulários do portal que não são a Requisição de Investimento). */
  rows?: Array<[string, string]>;
  comment?: { author: string | null; text: string } | null;
  changes?: FieldChange[];
  action: { label: string; url: string };
  footerNote?: string;
}

function summaryRows(summary: RequestSummary): Array<[string, string]> {
  return [
    ['Número', summary.code],
    ['Solicitante', summary.requesterName],
    ['Área', summary.areaName],
    ['Centro de custo', summary.costCenter],
    [summary.isInBudget2026 ? 'Estimativa atual' : 'Estimativa de gasto', formatAmount(summary.estimatedAmount)],
    ['Consta Orçamento 2026', summary.isInBudget2026 ? 'Sim' : 'Não'],
    ['Status', INVESTMENT_REQUEST_STATUS_LABELS[summary.status]],
  ];
}

/** Layout único (HTML com tabelas e estilos inline, compatível com clientes de e-mail) + versão texto. */
function layout(input: LayoutInput): { html: string; text: string } {
  const paragraphsHtml = input.paragraphs
    .map((paragraph) => `<p style="margin:0 0 12px;line-height:1.5">${escapeHtml(paragraph)}</p>`)
    .join('');
  const rows = input.summary ? summaryRows(input.summary) : (input.rows ?? []);
  const summaryHtml = rows.length
    ? `<table role="presentation" cellpadding="6" cellspacing="0" style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">${rows
        .map(
          ([label, value]) =>
            `<tr><td style="border-bottom:1px solid #e5e7eb;color:#4b5563;width:40%">${escapeHtml(label)}</td><td style="border-bottom:1px solid #e5e7eb;font-weight:600">${escapeHtml(value)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const commentHtml = input.comment
    ? `<div style="border-left:4px solid ${BRAND_COLOR};background:#f3f6fa;padding:12px;margin:16px 0"><strong>Comentário${
        input.comment.author ? ` de ${escapeHtml(input.comment.author)}` : ''
      }:</strong><br>${escapeHtml(input.comment.text)}</div>`
    : '';
  const changesHtml = input.changes?.length
    ? `<table role="presentation" cellpadding="6" cellspacing="0" style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px"><tr style="background:#f3f4f6"><th align="left">Campo</th><th align="left">Antes</th><th align="left">Depois</th></tr>${input.changes
        .map(
          (change) =>
            `<tr><td style="border-bottom:1px solid #e5e7eb">${escapeHtml(change.label)}</td><td style="border-bottom:1px solid #e5e7eb;color:#6b7280">${escapeHtml(change.before ?? '—')}</td><td style="border-bottom:1px solid #e5e7eb;font-weight:600">${escapeHtml(change.after ?? '—')}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(SYSTEM_NAME)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Segoe UI,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="background:${BRAND_COLOR};color:#ffffff;padding:16px 24px;font-size:16px;font-weight:600">${escapeHtml(SYSTEM_NAME)}</td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 12px">Olá, ${escapeHtml(input.recipientName)}.</p>
<h1 style="font-size:20px;margin:0 0 16px;color:${BRAND_COLOR}">${escapeHtml(input.headline)}</h1>
${paragraphsHtml}${summaryHtml}${changesHtml}${commentHtml}
<p style="margin:24px 0"><a href="${escapeHtml(input.action.url)}" style="background:${BRAND_COLOR};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block;font-weight:600">${escapeHtml(input.action.label)}</a></p>
${input.footerNote ? `<p style="font-size:13px;color:#6b7280">${escapeHtml(input.footerNote)}</p>` : ''}
</td></tr>
<tr><td style="padding:16px 24px;font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb">Mensagem automática do sistema ${escapeHtml(SYSTEM_NAME)}. Não responda este e-mail.</td></tr>
</table></td></tr></table></body></html>`;

  const textParts = [
    `Olá, ${input.recipientName}.`,
    '',
    input.headline,
    '',
    ...input.paragraphs,
    ...(rows.length ? ['', ...rows.map(([label, value]) => `${label}: ${value}`)] : []),
    ...(input.changes?.length
      ? ['', 'Alterações:', ...input.changes.map((c) => `- ${c.label}: ${c.before ?? '—'} → ${c.after ?? '—'}`)]
      : []),
    ...(input.comment ? ['', `Comentário${input.comment.author ? ` de ${input.comment.author}` : ''}: ${input.comment.text}`] : []),
    '',
    `${input.action.label}: ${input.action.url}`,
    ...(input.footerNote ? ['', input.footerNote] : []),
    '',
    `Mensagem automática do sistema ${SYSTEM_NAME}.`,
  ];
  return { html, text: textParts.join('\n') };
}

function subject(summary: RequestSummary, event: string): string {
  return `[${SYSTEM_NAME}] ${summary.code} — ${event}`;
}

export interface TemplateContext {
  recipientName: string;
  summary: RequestSummary;
  requestUrl: string;
  approvalsUrl: string;
}

export const EmailTemplates = {
  createdForRequester(ctx: TemplateContext): RenderedEmail {
    return {
      subject: subject(ctx.summary, 'Solicitação registrada'),
      ...layout({
        recipientName: ctx.recipientName,
        headline: 'Sua solicitação foi registrada',
        paragraphs: ['Ela seguiu para análise da Controladoria. Você será avisado(a) a cada movimentação.'],
        summary: ctx.summary,
        action: { label: 'Acompanhar solicitação', url: ctx.requestUrl },
      }),
    };
  },

  createdForControladoria(ctx: TemplateContext): RenderedEmail {
    return {
      subject: subject(ctx.summary, 'Nova solicitação aguardando análise'),
      ...layout({
        recipientName: ctx.recipientName,
        headline: 'Nova solicitação aguardando a Controladoria',
        paragraphs: [
          `${ctx.summary.requesterName} criou uma solicitação de investimento.`,
          'Revise os dados, ajuste se necessário e aprove ou rejeite para que ela siga o fluxo.',
        ],
        summary: ctx.summary,
        action: { label: 'Analisar solicitação', url: ctx.requestUrl },
      }),
    };
  },

  updatedForRequester(ctx: TemplateContext & { actorName: string | null; changes: FieldChange[] }): RenderedEmail {
    return {
      subject: subject(ctx.summary, 'Dados ajustados pela Controladoria'),
      ...layout({
        recipientName: ctx.recipientName,
        headline: 'A Controladoria ajustou sua solicitação',
        paragraphs: [
          `${ctx.actorName ?? 'A Controladoria'} alterou os campos abaixo. A solicitação continua em análise.`,
        ],
        summary: ctx.summary,
        changes: ctx.changes,
        action: { label: 'Ver alterações', url: ctx.requestUrl },
      }),
    };
  },

  controladoriaApprovedForRequester(
    ctx: TemplateContext & { nextAreaNames: string[]; comment: string | null; actorName: string | null },
  ): RenderedEmail {
    return {
      subject: subject(ctx.summary, 'Aprovada pela Controladoria'),
      ...layout({
        recipientName: ctx.recipientName,
        headline: 'Sua solicitação foi aprovada pela Controladoria',
        paragraphs: [`Agora ela aguarda a validação de: ${ctx.nextAreaNames.join(', ')}.`],
        summary: ctx.summary,
        comment: ctx.comment ? { author: ctx.actorName, text: ctx.comment } : null,
        action: { label: 'Acompanhar solicitação', url: ctx.requestUrl },
      }),
    };
  },

  actionRequiredForArea(ctx: TemplateContext & { areaName: string }): RenderedEmail {
    return {
      subject: subject(ctx.summary, `Ação necessária: validação ${ctx.areaName}`),
      ...layout({
        recipientName: ctx.recipientName,
        headline: `Validação da área ${ctx.areaName} necessária`,
        paragraphs: [
          'A Controladoria aprovou esta solicitação e ela depende da validação da sua área.',
          'Qualquer responsável da área pode aprovar ou rejeitar (rejeição exige comentário).',
        ],
        summary: ctx.summary,
        action: { label: 'Aprovar ou rejeitar', url: ctx.requestUrl },
        footerNote: `Todas as pendências: ${ctx.approvalsUrl}`,
      }),
    };
  },

  areaApprovedForRequester(
    ctx: TemplateContext & { areaName: string; approvedCount: number; totalCount: number; comment: string | null; actorName: string | null },
  ): RenderedEmail {
    return {
      subject: subject(ctx.summary, `Aprovada pela área ${ctx.areaName}`),
      ...layout({
        recipientName: ctx.recipientName,
        headline: `A área ${ctx.areaName} aprovou sua solicitação`,
        paragraphs: [`Progresso das validações: ${ctx.approvedCount} de ${ctx.totalCount} áreas.`],
        summary: ctx.summary,
        comment: ctx.comment ? { author: ctx.actorName, text: ctx.comment } : null,
        action: { label: 'Acompanhar solicitação', url: ctx.requestUrl },
      }),
    };
  },

  rejected(ctx: TemplateContext & { areaName: string; actorName: string | null; comment: string | null }): RenderedEmail {
    return {
      subject: subject(ctx.summary, 'Solicitação rejeitada'),
      ...layout({
        recipientName: ctx.recipientName,
        headline: 'Solicitação rejeitada',
        paragraphs: [
          `A solicitação foi rejeitada por ${ctx.areaName} e o fluxo foi encerrado.`,
          'Se necessário, crie uma nova solicitação considerando o comentário abaixo.',
        ],
        summary: ctx.summary,
        comment: { author: ctx.actorName, text: ctx.comment ?? 'Sem comentário.' },
        action: { label: 'Ver solicitação', url: ctx.requestUrl },
      }),
    };
  },

  approved(ctx: TemplateContext): RenderedEmail {
    return {
      subject: subject(ctx.summary, 'Aprovação final'),
      ...layout({
        recipientName: ctx.recipientName,
        headline: 'Solicitação aprovada em todas as etapas',
        paragraphs: [`Valor aprovado: ${formatAmount(ctx.summary.estimatedAmount)}.`],
        summary: ctx.summary,
        action: { label: 'Ver solicitação', url: ctx.requestUrl },
      }),
    };
  },

  canceled(ctx: TemplateContext & { comment: string | null }): RenderedEmail {
    return {
      subject: subject(ctx.summary, 'Cancelada pelo solicitante'),
      ...layout({
        recipientName: ctx.recipientName,
        headline: 'Solicitação cancelada',
        paragraphs: [`${ctx.summary.requesterName} cancelou a solicitação. Nenhuma ação é necessária.`],
        summary: ctx.summary,
        comment: ctx.comment ? { author: ctx.summary.requesterName, text: ctx.comment } : null,
        action: { label: 'Ver solicitação', url: ctx.requestUrl },
      }),
    };
  },

  passwordSetup(input: {
    recipientName: string;
    url: string;
    purpose: 'INVITE' | 'PASSWORD_RESET';
    expiresInLabel: string;
  }): RenderedEmail {
    const isInvite = input.purpose === 'INVITE';
    return {
      subject: `[${SYSTEM_NAME}] ${isInvite ? 'Convite de acesso' : 'Redefinição de senha'}`,
      ...layout({
        recipientName: input.recipientName,
        headline: isInvite ? 'Você recebeu acesso ao sistema' : 'Redefinição de senha solicitada',
        paragraphs: [
          isInvite
            ? 'Um administrador criou seu acesso. Defina sua senha pelo botão abaixo.'
            : 'Recebemos um pedido para redefinir sua senha. Se não foi você, ignore este e-mail.',
          `O link é de uso único e expira em ${input.expiresInLabel}.`,
        ],
        action: { label: isInvite ? 'Definir minha senha' : 'Redefinir senha', url: input.url },
      }),
    };
  },
};

/** E-mail de notificação dos formulários do portal (ex.: recarga de cartão), no mesmo layout. */
export function portalNotificationEmail(input: {
  recipientName: string;
  code: string;
  event: string;
  headline: string;
  paragraphs: string[];
  rows: Array<[string, string]>;
  comment?: { author: string | null; text: string } | null;
  action: { label: string; url: string };
}): RenderedEmail {
  return {
    subject: `[${SYSTEM_NAME}] ${input.code} — ${input.event}`,
    ...layout({
      recipientName: input.recipientName,
      headline: input.headline,
      paragraphs: input.paragraphs,
      rows: input.rows,
      comment: input.comment ?? null,
      action: input.action,
    }),
  };
}

/** Mensagem escrita pelo usuário (texto puro): o HTML é só o texto escapado, com quebras de linha. */
export function plainTextEmail(body: string): { html: string; text: string } {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="font-family:Segoe UI,Arial,sans-serif;color:#111827;line-height:1.5">${escapeHtml(
    body,
  ).replace(/\r?\n/g, '<br>')}</body></html>`;
  return { html, text: body };
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { form, FormField, submit, validateStandardSchema } from '@angular/forms/signals';
import { Money } from '@reqinv/br-utils';
import {
  EXPENSE_DOCUMENT_TYPE_LABELS,
  EXPENSE_DOCUMENT_TYPES,
  MAX_STATEMENT_ATTACHMENTS,
  MAX_TOPUP_EXPENSES,
  sumExpenses,
  topupPayloadSchema,
  topupSubmissionSchema,
  type AttachmentDto,
  type DuplicateMatchDto,
  type FormOptionsResponse,
  type TopupPayload,
} from '@reqinv/contracts';
import { problemMessage } from '../../../core/http/problem';
import { AttachmentPicker } from '../../../shared/components/attachment-picker';
import { CurrencyInput } from '../../../shared/components/currency-input';
import { FieldError } from '../../../shared/components/field-error';
import { applyContractLimits } from '../../../shared/forms/contract-limits';
import { FormFieldShell } from '../../../shared/forms/form-field';
import { MaskedInput } from '../../../shared/forms/masked-input';
import { CPF_CNPJ_MASK, DIGITS_MASK, NFE_ACCESS_KEY_MASK } from '../../../shared/forms/masks';
import { StatusBadge } from '../../../shared/components/status-badge';
import { BrlPipe, CalendarDatePipe } from '../../../shared/pipes';
import { TopupsApi } from '../data-access/topups.api';
import { emptyExpenseRow, PASTE_COLUMNS, parseExcelRows, toPayload, type TopupFormModel } from './topup-form.model';

/** Situação fiscal de linhas já analisadas (aceitas ficam travadas; rejeitadas mostram o motivo). */
export interface ExpenseReviewInfo {
  fiscalStatus: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  rejection: string | null;
}

const HEADER_LABELS: Record<string, string> = {
  cardIssuer: 'Operadora do cartão',
  cardLastDigits: 'Final do cartão',
  holderName: 'Portador',
  holderEmail: 'E-mail do portador',
  periodStart: 'Período — início',
  periodEnd: 'Período — fim',
  requestedAmount: 'Valor de recarga',
  requestedAmountJustification: 'Justificativa do valor',
  observations: 'Observações',
  balanceAttachmentId: 'Print do saldo',
  statementAttachmentIds: 'Prints do extrato',
  expenses: 'Despesas',
};
const EXPENSE_LABELS: Record<string, string> = {
  issueDate: 'Data emissão NF',
  nfNumber: 'Número da NF',
  nfSeries: 'Série da NF',
  holderName: 'Portador',
  amount: 'Valor',
  supplierName: 'Fornecedor',
  observation: 'Observação',
  costCenterId: 'Centro de custo',
  supplierDocument: 'CNPJ/CPF',
  documentType: 'Tipo de documento',
  accessKey: 'Chave de acesso',
  category: 'Categoria',
  description: 'Descrição',
  attachmentId: 'Nota fiscal (anexo)',
};

type Mode = 'draft' | 'submit';

/** O contrato valida o final do cartão por padrão (4 dígitos), não por tamanho máximo. */
const CARD_LAST_DIGITS = 4;

/**
 * Formulário do solicitante (Etapa 1): cabeçalho, anexos de saldo/extrato e grade de despesas.
 * Rascunho aceita campos vazios; o envio aplica as mesmas regras de completude do backend.
 */
@Component({
  selector: 'app-topup-form',
  imports: [FormField, FormFieldShell, MaskedInput, FieldError, CurrencyInput, AttachmentPicker, StatusBadge, BrlPipe, CalendarDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './topup-form.html',
  styleUrl: './topup-form.scss',
})
export class TopupForm {
  private readonly api = inject(TopupsApi);

  readonly options = input.required<FormOptionsResponse>();
  readonly initialValue = input.required<TopupFormModel>();
  readonly initialAttachments = input<AttachmentDto[]>([]);
  readonly review = input<Record<string, ExpenseReviewInfo>>({});
  readonly topupId = input<string | null>(null);
  readonly isBusy = input(false);
  readonly saved = output<TopupPayload>();
  readonly submitted = output<TopupPayload>();
  readonly canceled = output<void>();

  protected readonly maxRows = MAX_TOPUP_EXPENSES;
  protected readonly maxStatements = MAX_STATEMENT_ATTACHMENTS;
  protected readonly documentTypes = EXPENSE_DOCUMENT_TYPES;
  protected readonly documentTypeLabels = EXPENSE_DOCUMENT_TYPE_LABELS;
  protected readonly pasteColumns = PASTE_COLUMNS;
  protected readonly cpfCnpjMask = CPF_CNPJ_MASK;
  protected readonly accessKeyMask = NFE_ACCESS_KEY_MASK;
  protected readonly digitsMask = DIGITS_MASK;
  protected readonly cardDigits = CARD_LAST_DIGITS;

  protected readonly model = linkedSignal(() => structuredClone(this.initialValue()));
  private readonly mode = signal<Mode>('draft');
  protected readonly topupForm = form(this.model, (path) => {
    validateStandardSchema(path, () => (this.mode() === 'submit' ? topupSubmissionSchema : topupPayloadSchema));
    applyContractLimits(path, topupPayloadSchema);
  });
  protected readonly showErrorSummary = signal(false);
  protected readonly attachmentsById = linkedSignal(
    () => new Map(this.initialAttachments().map((attachment) => [attachment.id, attachment])),
  );
  protected readonly pasteText = signal('');
  protected readonly pasteMessage = signal<string | null>(null);
  protected readonly duplicates = signal<DuplicateMatchDto[]>([]);
  protected readonly duplicateError = signal<string | null>(null);
  protected readonly isCheckingDuplicates = signal(false);
  /** Valor de recarga acompanha o total enquanto o usuário não o altera manualmente. */
  private readonly isAmountManual = linkedSignal(() => {
    const initial = this.initialValue();
    return initial.requestedAmount !== '' && initial.requestedAmount !== sumExpenses(toAmounts(initial)).toDecimalString();
  });

  protected readonly costCenters = computed(() => this.options().costCenters);
  protected readonly categories = computed(() => this.options().lookups.EXPENSE_CATEGORY ?? []);
  protected readonly total = computed(() => sumExpenses(toAmounts(this.model())).toDecimalString());
  protected readonly difference = computed(() => {
    const requested = this.model().requestedAmount;
    if (!Money.isValidDecimalString(requested)) {
      return null;
    }
    const diff = Money.fromDecimalString(requested).subtract(Money.fromDecimalString(this.total()));
    return diff.isZero() ? null : diff.toDecimalString();
  });
  protected readonly balanceAttachments = computed(() => this.attachmentList([this.model().balanceAttachmentId]));
  protected readonly statementAttachments = computed(() => this.attachmentList(this.model().statementAttachmentIds));
  protected readonly duplicatesByIndex = computed(() => new Map(this.duplicates().map((match) => [match.index, match.requests])));

  constructor() {
    effect(() => {
      // Compara com o valor que será gravado: total zero vira '' (campo vazio). Comparar com o total
      // em si ('0.00' !== '') regravaria o modelo a cada execução, em loop infinito.
      const total = this.total();
      const suggested = total === '0.00' ? '' : total;
      if (!this.isAmountManual() && untracked(() => this.model().requestedAmount) !== suggested) {
        this.model.update((current) => ({ ...current, requestedAmount: suggested }));
      }
    });
  }

  protected isLocked(id: string): boolean {
    return this.review()[id]?.fiscalStatus === 'ACCEPTED';
  }

  protected reviewOf(id: string): ExpenseReviewInfo | undefined {
    return id ? this.review()[id] : undefined;
  }

  protected costCenterLabel(id: string): string {
    const costCenter = this.costCenters().find((candidate) => candidate.id === id);
    return costCenter ? `${costCenter.code} — ${costCenter.name}` : '—';
  }

  protected onRequestedAmountEdited(): void {
    this.isAmountManual.set(true);
  }

  protected useTotalAsRequested(): void {
    this.isAmountManual.set(false);
  }

  protected addRow(): void {
    this.model.update((current) => {
      if (current.expenses.length >= MAX_TOPUP_EXPENSES) {
        return current;
      }
      const previous = current.expenses.at(-1);
      return { ...current, expenses: [...current.expenses, emptyExpenseRow(previous, { holderName: current.holderName })] };
    });
  }

  protected removeRow(index: number): void {
    this.model.update((current) => ({ ...current, expenses: current.expenses.filter((_, position) => position !== index) }));
    this.duplicates.set([]);
  }

  protected addPastedRows(): void {
    const current = this.model();
    const rows = parseExcelRows(this.pasteText(), {
      costCenters: this.costCenters(),
      categories: this.categories(),
      previous: current.expenses.at(-1),
    });
    const isOnlyEmptyRow = current.expenses.length === 1 && isBlankRow(current.expenses[0]);
    const base = isOnlyEmptyRow ? [] : current.expenses;
    const room = MAX_TOPUP_EXPENSES - base.length;
    const accepted = rows.slice(0, Math.max(room, 0));
    this.model.set({ ...current, expenses: [...base, ...accepted] });
    this.pasteText.set('');
    this.pasteMessage.set(
      accepted.length < rows.length
        ? `${accepted.length} linha(s) adicionada(s). Limite de ${MAX_TOPUP_EXPENSES} linhas atingido.`
        : `${accepted.length} linha(s) adicionada(s). Confira os campos destacados.`,
    );
  }

  protected setBalance(attachment: AttachmentDto | null): void {
    if (attachment) {
      this.remember(attachment);
    }
    this.model.update((current) => ({ ...current, balanceAttachmentId: attachment?.id ?? '' }));
  }

  protected addStatement(attachment: AttachmentDto): void {
    this.remember(attachment);
    this.model.update((current) => ({ ...current, statementAttachmentIds: [...current.statementAttachmentIds, attachment.id] }));
  }

  protected removeStatement(id: string): void {
    this.model.update((current) => ({
      ...current,
      statementAttachmentIds: current.statementAttachmentIds.filter((candidate) => candidate !== id),
    }));
  }

  protected setRowAttachment(index: number, attachment: AttachmentDto | null): void {
    if (attachment) {
      this.remember(attachment);
    }
    this.model.update((current) => ({
      ...current,
      expenses: current.expenses.map((row, position) => (position === index ? { ...row, attachmentId: attachment?.id ?? '' } : row)),
    }));
  }

  protected codesOf(matches: Array<{ code: string }>): string {
    return matches.map((match) => match.code).join(', ');
  }

  protected rowAttachments(id: string): AttachmentDto[] {
    return this.attachmentList([id]);
  }

  /** "expenses.3.amount" → "Linha 4 — Valor". */
  protected errorLabel(error: { fieldTree: () => { name(): string } }): string {
    const rootPrefix = `${this.topupForm().name()}.`;
    const path = error.fieldTree().name().replace(rootPrefix, '').split('.').filter((part) => part !== '');
    if (path[0] === 'expenses' && path.length >= 3) {
      return `Linha ${Number(path[1]) + 1} — ${EXPENSE_LABELS[path[2]] ?? path[2]}`;
    }
    return HEADER_LABELS[path[0] ?? ''] ?? '';
  }

  protected focusError(event: Event, error: { fieldTree: () => { focusBoundControl(): void } }): void {
    event.preventDefault();
    error.fieldTree().focusBoundControl();
  }

  protected async save(): Promise<void> {
    this.mode.set('draft');
    await this.validateAndEmit(() => this.saved.emit(toPayload(this.model())));
  }

  protected async send(): Promise<void> {
    this.mode.set('submit');
    await this.validateAndEmit(async () => {
      const payload = toPayload(this.model());
      // Duplicidade em outras solicitações é alerta (não bloqueia): o usuário confirma.
      const matches = await this.checkDuplicates(payload);
      if (matches.length === 0) {
        this.submitted.emit(payload);
      }
    });
  }

  protected confirmSendWithDuplicates(): void {
    this.submitted.emit(toPayload(this.model()));
  }

  protected async checkDuplicatesNow(): Promise<void> {
    const parsed = topupPayloadSchema.safeParse(this.model());
    if (!parsed.success) {
      this.duplicateError.set('Corrija os campos destacados (CNPJ/CPF, NF ou chave de acesso) antes de verificar.');
      return;
    }
    await this.checkDuplicates(parsed.data);
  }

  private async checkDuplicates(payload: TopupPayload): Promise<DuplicateMatchDto[]> {
    this.isCheckingDuplicates.set(true);
    this.duplicateError.set(null);
    try {
      const matches = await this.api.duplicates({
        topupId: this.topupId(),
        notes: payload.expenses.map((expense) => ({
          supplierDocument: expense.supplierDocument,
          nfNumber: expense.nfNumber,
          nfSeries: expense.nfSeries,
          accessKey: expense.accessKey,
        })),
      });
      this.duplicates.set(matches);
      return matches;
    } catch (error) {
      this.duplicateError.set(problemMessage(error));
      return [];
    } finally {
      this.isCheckingDuplicates.set(false);
    }
  }

  private async validateAndEmit(action: () => void | Promise<void>): Promise<void> {
    const isValid = await submit(this.topupForm, async () => {
      await action();
      return undefined;
    });
    this.showErrorSummary.set(!isValid);
    if (!isValid) {
      this.topupForm().errorSummary()[0]?.fieldTree().focusBoundControl();
    }
  }

  private remember(attachment: AttachmentDto): void {
    this.attachmentsById.update((current) => new Map(current).set(attachment.id, attachment));
  }

  private attachmentList(ids: string[]): AttachmentDto[] {
    const known = this.attachmentsById();
    return ids.flatMap((id) => {
      const attachment = id ? known.get(id) : undefined;
      return attachment ? [attachment] : [];
    });
  }
}

function toAmounts(model: TopupFormModel): Array<{ amount: string | null }> {
  return model.expenses.map((expense) => ({ amount: expense.amount || null }));
}

function isBlankRow(row: TopupFormModel['expenses'][number]): boolean {
  return Object.entries(row).every(([key, value]) => key === 'holderName' || key === 'costCenterId' || value === '');
}

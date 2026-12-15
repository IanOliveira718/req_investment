import { ChangeDetectionStrategy, Component, computed, effect, input, linkedSignal, output, signal } from '@angular/core';
import { form, FormField, submit, validateStandardSchema } from '@angular/forms/signals';
import { Money } from '@reqinv/br-utils';
import {
  accountingConclusionSchema,
  EXPENSE_DOCUMENT_TYPE_LABELS,
  EXPENSE_DOCUMENT_TYPES,
  FISCAL_REJECTION_REASON_LABELS,
  FISCAL_REJECTION_REASONS,
  fiscalConclusionSchema,
  renderTopupMessage,
  returnTopupSchema,
  scheduledMessageSchema,
  SUPPLIER_REGISTRATION_LABELS,
  SUPPLIER_REGISTRATIONS,
  TOPUP_MESSAGE_TEMPLATE,
  topupRegistrationSchema,
  type AccountingConclusionRequest,
  type AttachmentDto,
  type CostCenterDto,
  type ExpenseDocumentType,
  type FiscalConclusionRequest,
  type FiscalRejectionReason,
  type SupplierRegistration,
  type ScheduledMessageRequest,
  type TopupDraftExpenseDto,
  type TopupDto,
  type TopupRegistrationRequest,
} from '@reqinv/contracts';
import { AttachmentPicker } from '../../../shared/components/attachment-picker';
import { CurrencyInput } from '../../../shared/components/currency-input';
import { applyContractLimits, minimumCharacters } from '../../../shared/forms/contract-limits';
import { FormFieldShell } from '../../../shared/forms/form-field';
import { BrlPipe, CalendarDatePipe } from '../../../shared/pipes';
import { MessageDraft, MessageEditor, toLocalInput, toMessageRequest } from './message-editor';

/** Justificativa exigida quando o valor recarregado difere do solicitado. */
const TOPUP_JUSTIFICATION_MIN = 10;

const todayInSaoPaulo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function pendingExpenses(topup: TopupDto): TopupDraftExpenseDto[] {
  return topup.expenses.filter((expense) => expense.fiscalStatus === 'PENDING');
}

function nfLabel(expense: TopupDraftExpenseDto): string {
  return expense.nfNumber ? `${expense.nfNumber}${expense.nfSeries ? `-${expense.nfSeries}` : ''}` : '—';
}

// ---------- Etapa 2: Contábil ----------

interface AccountingModel {
  accountingDocument: string;
  accountingDate: string;
  accountingNotes: string;
  expenses: Array<{ id: string; accountingAccount: string; costCenterId: string }>;
}

@Component({
  selector: 'app-accounting-panel',
  imports: [FormField, FormFieldShell, BrlPipe, CalendarDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stage" aria-labelledby="stage-accounting">
      <h2 id="stage-accounting">Lançamento contábil</h2>
      <p class="text-muted">Informe conta contábil e centro de custo de cada nota em análise e o lançamento no Protheus.</p>
      <div class="table-wrapper">
        <table class="table table--stack">
          <caption class="visually-hidden">Notas em análise contábil</caption>
          <thead>
            <tr><th scope="col">NF</th><th scope="col">Data</th><th scope="col">Fornecedor</th><th scope="col" class="text-right">Valor</th><th scope="col">Categoria</th><th scope="col">Conta contábil</th><th scope="col">Centro de custo</th></tr>
          </thead>
          <tbody>
            @for (expense of pending(); track expense.id; let index = $index) {
              <tr>
                <td data-label="NF">{{ nf(expense) }}</td>
                <td data-label="Data">{{ expense.issueDate | calendarDate }}</td>
                <td data-label="Fornecedor">{{ expense.supplierName }}</td>
                <td data-label="Valor" class="text-right nowrap">{{ expense.amount | brl }}</td>
                <td data-label="Categoria">{{ expense.category }}</td>
                <td data-label="Conta contábil">
                  <app-form-field hideLabel [label]="'Conta contábil da NF ' + nf(expense)">
                    <input [id]="'acc-' + index" type="text" autocomplete="off" placeholder="Ex.: 3.1.01.001" [formField]="accountingForm.expenses[index].accountingAccount" />
                  </app-form-field>
                </td>
                <td data-label="Centro de custo">
                  <app-form-field hideLabel [label]="'Centro de custo da NF ' + nf(expense)">
                    <select [id]="'cc-' + index" [formField]="accountingForm.expenses[index].costCenterId">
                      <option value="">Selecione…</option>
                      @for (costCenter of costCenters(); track costCenter.id) {
                        <option [value]="costCenter.id">{{ costCenter.code }} — {{ costCenter.name }}</option>
                      }
                    </select>
                  </app-form-field>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="form-grid">
        <app-form-field class="col-4" label="Documento / lote Protheus" required>
          <input id="accountingDocument" type="text" autocomplete="off" placeholder="Número do documento ou lote" [formField]="accountingForm.accountingDocument" />
        </app-form-field>
        <app-form-field class="col-4" label="Data do lançamento" required>
          <input id="accountingDate" type="date" [formField]="accountingForm.accountingDate" />
        </app-form-field>
        <app-form-field class="col-12" label="Observações">
          <textarea id="accountingNotes" class="textarea--small" placeholder="Informações adicionais (opcional)" [formField]="accountingForm.accountingNotes"></textarea>
        </app-form-field>
      </div>
      <div class="actions">
        <button type="button" class="btn btn--primary" (click)="conclude()" [disabled]="isBusy()">Concluir lançamento</button>
      </div>

      <div class="return-box">
        <app-form-field label="Devolver ao solicitante — motivo">
          <textarea id="accounting-return" class="textarea--small" placeholder="Explique o que o solicitante precisa corrigir" [formField]="returnForm.reason"></textarea>
        </app-form-field>
        <div class="actions">
          <button type="button" class="btn btn--danger" (click)="sendBack()" [disabled]="isBusy()">Devolver ao solicitante</button>
        </div>
      </div>
    </section>
  `,
  styles: `.return-box { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--color-border); }`,
})
export class AccountingPanel {
  readonly topup = input.required<TopupDto>();
  readonly costCenters = input.required<CostCenterDto[]>();
  readonly isBusy = input(false);
  readonly concluded = output<AccountingConclusionRequest>();
  readonly returned = output<string>();

  protected readonly pending = computed(() => pendingExpenses(this.topup()));
  protected readonly model = linkedSignal<AccountingModel>(() => ({
    accountingDocument: this.topup().accountingDocument ?? '',
    accountingDate: this.topup().accountingDate ?? todayInSaoPaulo(),
    accountingNotes: this.topup().accountingNotes ?? '',
    expenses: this.pending().map((expense) => ({
      id: expense.id,
      accountingAccount: expense.accountingAccount ?? '',
      costCenterId: expense.costCenter?.id ?? '',
    })),
  }));
  protected readonly accountingForm = form(this.model, (path) => {
    validateStandardSchema(path, accountingConclusionSchema);
    applyContractLimits(path, accountingConclusionSchema);
  });
  private readonly returnModel = signal({ reason: '' });
  protected readonly returnForm = form(this.returnModel, (path) => {
    validateStandardSchema(path, returnTopupSchema);
    applyContractLimits(path, returnTopupSchema);
  });
  protected readonly nf = nfLabel;

  protected async conclude(): Promise<void> {
    await submit(this.accountingForm, async () => {
      this.concluded.emit(accountingConclusionSchema.parse(this.model()));
      return undefined;
    });
  }

  protected async sendBack(): Promise<void> {
    await submit(this.returnForm, async () => {
      this.returned.emit(returnTopupSchema.parse(this.returnModel()).reason);
      return undefined;
    });
  }
}

// ---------- Etapa 3: Fiscal ----------

interface FiscalRow {
  id: string;
  decision: 'ACCEPT' | 'REJECT' | '';
  rejectionReason: FiscalRejectionReason | '';
  rejectionDetail: string;
  supplierRegistration: SupplierRegistration | '';
  protheusSupplierCode: string;
  protheusSupplierStore: string;
  documentType: ExpenseDocumentType;
}

@Component({
  selector: 'app-fiscal-panel',
  imports: [FormField, FormFieldShell, AttachmentPicker, BrlPipe, CalendarDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stage" aria-labelledby="stage-fiscal">
      <h2 id="stage-fiscal">Análise fiscal</h2>
      <p class="text-muted">
        Aceite ou rejeite cada nota. Para aceitar, informe a situação do fornecedor no Protheus (código e loja).
        Qualquer rejeição devolve a solicitação ao solicitante e avisa o Contábil.
      </p>
      <div class="actions actions--start">
        <button type="button" class="btn btn--secondary btn--small" (click)="acceptAll()">Marcar todas como aceitas</button>
      </div>
      @for (expense of pending(); track expense.id; let index = $index) {
        <fieldset class="note" [class.note--rejected]="model().expenses[index].decision === 'REJECT'">
          <legend>NF {{ nf(expense) }} — {{ expense.supplierName }} · {{ expense.amount | brl }}</legend>
          <p class="note__meta">
            {{ expense.issueDate | calendarDate }} · {{ supplierDocument(expense) }} · {{ expense.category }} · {{ expense.description }}
            @if (expense.accessKey) { <br /><span class="access-key">Chave: {{ expense.accessKey }}</span> }
          </p>
          @if (expense.duplicates.length > 0) {
            <p class="duplicate" role="note"><strong>Possível duplicidade</strong> com: {{ duplicateCodes(expense) }}</p>
          }
          <app-attachment-picker kind="NOTA_FISCAL" [readonly]="true" [compact]="true" [attachments]="attachmentsOf(expense)" />
          <div class="form-grid">
            <app-form-field class="col-4" label="Decisão" required>
              <select [id]="'f' + index + '-decision'" [formField]="fiscalForm.expenses[index].decision">
                <option value="">Selecione…</option>
                <option value="ACCEPT">Aceitar</option>
                <option value="REJECT">Rejeitar</option>
              </select>
            </app-form-field>
            <app-form-field class="col-4" label="Tipo de documento (confirmar)" required>
              <select [id]="'f' + index + '-type'" [formField]="fiscalForm.expenses[index].documentType">
                @for (type of documentTypes; track type) {
                  <option [value]="type">{{ documentTypeLabels[type] }}</option>
                }
              </select>
            </app-form-field>
            @if (model().expenses[index].decision === 'REJECT') {
              <app-form-field class="col-4" label="Motivo da rejeição" required>
                <select [id]="'f' + index + '-reason'" [formField]="fiscalForm.expenses[index].rejectionReason">
                  <option value="">Selecione…</option>
                  @for (reason of rejectionReasons; track reason) {
                    <option [value]="reason">{{ rejectionLabels[reason] }}</option>
                  }
                </select>
              </app-form-field>
              <app-form-field class="col-12" [label]="model().expenses[index].rejectionReason === 'OTHER' ? 'Detalhe' : 'Detalhe (opcional)'" [required]="model().expenses[index].rejectionReason === 'OTHER'">
                <input [id]="'f' + index + '-detail'" type="text" autocomplete="off" placeholder="Descreva o problema encontrado na nota" [formField]="fiscalForm.expenses[index].rejectionDetail" />
              </app-form-field>
            } @else {
              <app-form-field class="col-4" label="Fornecedor no Protheus" required>
                <select [id]="'f' + index + '-reg'" [formField]="fiscalForm.expenses[index].supplierRegistration">
                  <option value="">Selecione…</option>
                  @for (registration of registrations; track registration) {
                    <option [value]="registration">{{ registrationLabels[registration] }}</option>
                  }
                </select>
              </app-form-field>
              <app-form-field class="col-4" label="Código do fornecedor (SA2)" required>
                <input [id]="'f' + index + '-code'" type="text" autocomplete="off" placeholder="Código no Protheus" [formField]="fiscalForm.expenses[index].protheusSupplierCode" />
              </app-form-field>
              <app-form-field class="col-4" label="Loja" required>
                <input [id]="'f' + index + '-store'" type="text" autocomplete="off" placeholder="Ex.: 01" [formField]="fiscalForm.expenses[index].protheusSupplierStore" />
              </app-form-field>
              <div class="field col-4 align-end">
                <button type="button" class="btn btn--link btn--small" (click)="copySupplier(index)">Copiar fornecedor para as notas do mesmo CNPJ/CPF</button>
              </div>
            }
          </div>
        </fieldset>
      }
      <div class="actions">
        <button type="button" class="btn btn--primary" (click)="conclude()" [disabled]="isBusy()">Concluir análise fiscal</button>
      </div>
    </section>
  `,
  styles: `
    .note { border: 1px solid var(--color-border); border-radius: 8px; padding: 12px 16px; margin: 12px 0; }
    .note--rejected { border-color: var(--color-danger); background: var(--color-danger-soft); }
    .note legend { font-weight: 600; padding: 0 4px; }
    .note__meta { margin: 0 0 8px; color: var(--color-text-muted); font-size: 0.9rem; }
    .access-key { font-family: monospace; font-size: 0.8rem; word-break: break-all; }
    .duplicate { color: var(--color-warning); margin: 0 0 8px; }
    .align-end { align-self: end; }
    .actions--start { justify-content: flex-start; }
  `,
})
export class FiscalPanel {
  readonly topup = input.required<TopupDto>();
  readonly isBusy = input(false);
  readonly concluded = output<FiscalConclusionRequest>();

  protected readonly documentTypes = EXPENSE_DOCUMENT_TYPES;
  protected readonly documentTypeLabels = EXPENSE_DOCUMENT_TYPE_LABELS;
  protected readonly rejectionReasons = FISCAL_REJECTION_REASONS;
  protected readonly rejectionLabels = FISCAL_REJECTION_REASON_LABELS;
  protected readonly registrations = SUPPLIER_REGISTRATIONS;
  protected readonly registrationLabels = SUPPLIER_REGISTRATION_LABELS;
  protected readonly nf = nfLabel;

  protected readonly pending = computed(() => pendingExpenses(this.topup()));
  protected readonly model = linkedSignal<{ expenses: FiscalRow[] }>(() => ({
    expenses: this.pending().map((expense) => ({
      id: expense.id,
      decision: '',
      rejectionReason: '',
      rejectionDetail: '',
      supplierRegistration: expense.supplierRegistration ?? '',
      protheusSupplierCode: expense.protheusSupplierCode ?? '',
      protheusSupplierStore: expense.protheusSupplierStore ?? '',
      documentType: expense.documentTypeConfirmed ?? expense.documentType ?? 'OUTRO',
    })),
  }));
  protected readonly fiscalForm = form(this.model, (path) => {
    validateStandardSchema(path, fiscalConclusionSchema);
    applyContractLimits(path, fiscalConclusionSchema);
  });

  protected supplierDocument(expense: TopupDraftExpenseDto): string {
    return expense.supplierDocument ?? '—';
  }

  protected duplicateCodes(expense: TopupDraftExpenseDto): string {
    return expense.duplicates.map((match) => match.code).join(', ');
  }

  protected attachmentsOf(expense: TopupDraftExpenseDto): AttachmentDto[] {
    return expense.attachment ? [expense.attachment] : [];
  }

  protected acceptAll(): void {
    this.model.update((current) => ({ expenses: current.expenses.map((row) => ({ ...row, decision: 'ACCEPT' as const })) }));
  }

  /** O cadastro no Protheus é por fornecedor: replica nas notas do mesmo CNPJ/CPF ainda sem código. */
  protected copySupplier(index: number): void {
    const source = this.model().expenses[index];
    const document = this.pending()[index]?.supplierDocument;
    if (!source || !document) {
      return;
    }
    this.model.update((current) => ({
      expenses: current.expenses.map((row, position) =>
        this.pending()[position]?.supplierDocument === document && !row.protheusSupplierCode
          ? {
              ...row,
              supplierRegistration: source.supplierRegistration,
              protheusSupplierCode: source.protheusSupplierCode,
              protheusSupplierStore: source.protheusSupplierStore,
            }
          : row,
      ),
    }));
  }

  protected async conclude(): Promise<void> {
    await submit(this.fiscalForm, async () => {
      this.concluded.emit(fiscalConclusionSchema.parse(this.model()));
      return undefined;
    });
  }
}

// ---------- Etapa 4: Financeiro ----------

function defaultMessage(topup: TopupDto, amount: string, date: string): Pick<MessageDraft, 'subject' | 'body'> {
  const data = {
    code: topup.code,
    card: `${topup.cardIssuer ?? ''} final ${topup.cardLastDigits ?? ''}`.trim(),
    amount: Money.isValidDecimalString(amount) ? Money.fromDecimalString(amount).formatBrl() : '—',
    topupDate: date ? date.split('-').reverse().join('/') : '—',
  };
  return {
    subject: renderTopupMessage(TOPUP_MESSAGE_TEMPLATE.subject, data),
    body: renderTopupMessage(TOPUP_MESSAGE_TEMPLATE.body, data),
  };
}

@Component({
  selector: 'app-topup-panel',
  imports: [FormField, FormFieldShell, CurrencyInput, AttachmentPicker, MessageEditor, BrlPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stage" aria-labelledby="stage-topup">
      <h2 id="stage-topup">Recarga (Financeiro)</h2>
      @if (errors().length > 0) {
        <div class="alert alert--error" role="alert">
          <strong>Revise antes de registrar:</strong>
          <ul>@for (message of errors(); track $index) { <li>{{ message }}</li> }</ul>
        </div>
      }
      <div class="form-grid">
        <app-form-field class="col-4" label="Valor recarregado" required hint="Solicitado: {{ topup().requestedAmount | brl }}">
          <app-currency-input inputId="toppedUpAmount" [formField]="topupForm.toppedUpAmount" />
        </app-form-field>
        <app-form-field class="col-4" label="Data da recarga" required>
          <input id="toppedUpAt" type="date" [formField]="topupForm.toppedUpAt" />
        </app-form-field>
        @if (isDifferent()) {
          <app-form-field class="col-12" label="Justificativa (valor diferente do solicitado)" required>
            <textarea id="topupJustification" class="textarea--small" placeholder="Explique por que o valor recarregado difere do solicitado" [formField]="topupForm.topupJustification"></textarea>
          </app-form-field>
        }
        <div class="field col-12">
          <span class="field__label">Comprovantes da recarga<span class="required-mark" aria-hidden="true">*</span></span>
          <app-attachment-picker kind="COMPROVANTE_RECARGA" [multiple]="true" [attachments]="receipts()" buttonLabel="Anexar comprovante"
            (added)="addReceipt($event)" (removed)="removeReceipt($event)" />
        </div>
      </div>
      <h3>Mensagem ao solicitante e ao portador</h3>
      <app-message-editor prefix="topup-message" [(draft)]="message" [(edited)]="isMessageEdited" />
      <div class="actions">
        <button type="button" class="btn btn--primary" (click)="register()" [disabled]="isBusy()">Registrar recarga e agendar mensagem</button>
      </div>
    </section>
  `,
})
export class TopupPanel {
  readonly topup = input.required<TopupDto>();
  readonly isBusy = input(false);
  readonly registered = output<TopupRegistrationRequest>();

  protected readonly model = linkedSignal(() => ({
    toppedUpAmount: this.topup().requestedAmount ?? '',
    toppedUpAt: todayInSaoPaulo(),
    topupJustification: '',
  }));
  protected readonly topupForm = form(this.model, (path) => {
    validateStandardSchema(path.toppedUpAmount, topupRegistrationSchema.shape.toppedUpAmount);
    validateStandardSchema(path.toppedUpAt, topupRegistrationSchema.shape.toppedUpAt);
    applyContractLimits(path, topupRegistrationSchema);
    minimumCharacters(path.topupJustification, TOPUP_JUSTIFICATION_MIN);
  });
  protected readonly receipts = signal<AttachmentDto[]>([]);
  protected readonly message = linkedSignal<MessageDraft>(() => {
    const topup = this.topup();
    return {
      sendAtLocal: toLocalInput(new Date()),
      to: [topup.requesterEmail, topup.holderEmail].filter((email): email is string => !!email).filter((email, index, all) => all.indexOf(email) === index).join(', '),
      cc: '',
      ...defaultMessage(topup, topup.requestedAmount ?? '', todayInSaoPaulo()),
    };
  });
  protected readonly isMessageEdited = signal(false);
  protected readonly errors = signal<string[]>([]);
  protected readonly isDifferent = computed(() => {
    const { toppedUpAmount } = this.model();
    const requested = this.topup().requestedAmount;
    return Money.isValidDecimalString(toppedUpAmount) && !!requested && !Money.fromDecimalString(toppedUpAmount).equals(Money.fromDecimalString(requested));
  });

  constructor() {
    // O texto padrão acompanha valor e data enquanto o Financeiro não editar assunto/mensagem.
    effect(() => {
      const { toppedUpAmount, toppedUpAt } = this.model();
      if (!this.isMessageEdited()) {
        this.message.update((current) => ({ ...current, ...defaultMessage(this.topup(), toppedUpAmount, toppedUpAt) }));
      }
    });
  }

  protected addReceipt(attachment: AttachmentDto): void {
    this.receipts.update((current) => [...current, attachment]);
  }

  protected removeReceipt(id: string): void {
    this.receipts.update((current) => current.filter((attachment) => attachment.id !== id));
  }

  protected register(): void {
    const { toppedUpAmount, toppedUpAt, topupJustification } = this.model();
    const parsed = topupRegistrationSchema.safeParse({
      toppedUpAmount,
      toppedUpAt,
      topupJustification: topupJustification || null,
      receiptAttachmentIds: this.receipts().map((attachment) => attachment.id),
      message: toMessageRequest(this.message()),
    });
    if (!parsed.success) {
      this.errors.set([...new Set(parsed.error.issues.map((issue) => issue.message))]);
      return;
    }
    if (this.isDifferent() && topupJustification.trim().length < TOPUP_JUSTIFICATION_MIN) {
      this.errors.set([`O valor recarregado é diferente do solicitado: justifique (mínimo de ${TOPUP_JUSTIFICATION_MIN} caracteres)`]);
      return;
    }
    this.errors.set([]);
    this.registered.emit(parsed.data);
  }
}

// ---------- Mensagem agendada (edição/cancelamento até o envio) ----------

@Component({
  selector: 'app-message-panel',
  imports: [MessageEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stage" aria-labelledby="stage-message">
      <h2 id="stage-message">Mensagem agendada</h2>
      <p class="text-muted">Você pode alterar ou cancelar a mensagem até o envio. Depois de enviada, a solicitação é concluída.</p>
      @if (errors().length > 0) {
        <div class="alert alert--error" role="alert"><ul>@for (message of errors(); track $index) { <li>{{ message }}</li> }</ul></div>
      }
      <app-message-editor prefix="manage-message" [(draft)]="draft" />
      <div class="actions">
        @if (canCancel()) {
          <button type="button" class="btn btn--danger" (click)="canceled.emit()" [disabled]="isBusy()">Cancelar mensagem</button>
        }
        <button type="button" class="btn btn--primary" (click)="save()" [disabled]="isBusy()">{{ canCancel() ? 'Salvar alterações' : 'Agendar novamente' }}</button>
      </div>
    </section>
  `,
})
export class MessagePanel {
  readonly topup = input.required<TopupDto>();
  readonly isBusy = input(false);
  readonly saved = output<ScheduledMessageRequest>();
  readonly canceled = output<void>();

  protected readonly canCancel = computed(() => {
    const status = this.topup().message?.status;
    return status === 'SCHEDULED' || status === 'FAILED';
  });
  protected readonly draft = linkedSignal<MessageDraft>(() => {
    const message = this.topup().message;
    return {
      sendAtLocal: toLocalInput(message && message.status !== 'CANCELED' && message.status !== 'FAILED' ? new Date(message.sendAt) : new Date()),
      to: message?.to.join(', ') ?? '',
      cc: message?.cc.join(', ') ?? '',
      subject: message?.subject ?? '',
      body: message?.body ?? '',
    };
  });
  protected readonly errors = signal<string[]>([]);

  protected save(): void {
    const parsed = scheduledMessageSchema.safeParse(toMessageRequest(this.draft()));
    if (!parsed.success) {
      this.errors.set([...new Set(parsed.error.issues.map((issue) => issue.message))]);
      return;
    }
    this.errors.set([]);
    this.saved.emit(parsed.data);
  }
}


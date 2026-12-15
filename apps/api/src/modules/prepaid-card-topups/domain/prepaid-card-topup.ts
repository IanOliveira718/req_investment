import { Money } from '@reqinv/br-utils';
import {
  topupSubmissionIssues,
  type ExpenseDocumentType,
  type ExpenseFiscalStatus,
  type FiscalRejectionReason,
  type SupplierRegistration,
  type TopupExpensePayload,
  type TopupPayload,
  type TopupStatus,
} from '@reqinv/contracts';
import { AccessDeniedError } from '../../../shared/domain/domain-error';
import {
  TopupSelfApprovalError,
  TopupStatusError,
  TopupValidationError,
} from './prepaid-card-topup.errors';

const JUSTIFICATION_MIN = 10;
const EDITABLE_STATUSES: readonly TopupStatus[] = ['DRAFT', 'RETURNED'];
/** Até aqui o administrador ainda pode cancelar (depois a recarga já foi feita). */
const ADMIN_CANCELABLE_STATUSES: readonly TopupStatus[] = ['DRAFT', 'PENDING_ACCOUNTING', 'PENDING_FISCAL', 'RETURNED', 'PENDING_TOPUP'];

/** Campos da linha preenchidos pelo solicitante (mesmo formato do contrato). */
export type ExpenseFields = Omit<TopupExpensePayload, 'id'>;

export interface ExpenseFiscalState {
  status: ExpenseFiscalStatus;
  rejectionReason: FiscalRejectionReason | null;
  rejectionDetail: string | null;
  supplierRegistration: SupplierRegistration | null;
  protheusSupplierCode: string | null;
  protheusSupplierStore: string | null;
  documentTypeConfirmed: ExpenseDocumentType | null;
  decidedById: string | null;
  decidedAt: Date | null;
}

export interface TopupExpenseState {
  /** null = linha nova, ainda não gravada. */
  id: string | null;
  fields: ExpenseFields;
  accountingAccount: string | null;
  fiscal: ExpenseFiscalState;
}

/** Cabeçalho preenchido pelo solicitante (inclui os anexos de saldo e extrato). */
export type TopupHeader = Omit<TopupPayload, 'expenses'>;

export interface TopupState {
  id: string | null;
  requesterId: string;
  status: TopupStatus;
  header: TopupHeader;
  expenses: TopupExpenseState[];
  accounting: {
    document: string | null;
    date: string | null;
    notes: string | null;
    accountedById: string | null;
    accountedAt: Date | null;
  };
  returnReason: string | null;
  returnedFrom: 'ACCOUNTING' | 'FISCAL' | null;
  topup: {
    amount: string | null;
    date: string | null;
    justification: string | null;
    byId: string | null;
  };
  receiptAttachmentIds: string[];
  submittedAt: Date | null;
  completedAt: Date | null;
  /** Controle de concorrência otimista (updatedAt lido do banco). */
  version: Date | null;
}

export interface FiscalDecision {
  expenseId: string;
  decision: 'ACCEPT' | 'REJECT';
  rejectionReason: FiscalRejectionReason | null;
  rejectionDetail: string | null;
  supplierRegistration: SupplierRegistration | null;
  protheusSupplierCode: string | null;
  protheusSupplierStore: string | null;
  documentType: ExpenseDocumentType;
}

export type TopupEvent =
  | { type: 'created' }
  | { type: 'updated' }
  | { type: 'submitted'; isResubmission: boolean; reviewedCount: number }
  | { type: 'accounting-concluded' }
  | { type: 'returned'; origin: 'ACCOUNTING' | 'FISCAL'; reason: string }
  | { type: 'fiscal-concluded'; acceptedCount: number; rejectedCount: number }
  | { type: 'topup-registered' }
  | { type: 'canceled'; comment: string | null; byAdmin: boolean };

const PENDING_FISCAL: ExpenseFiscalState = {
  status: 'PENDING',
  rejectionReason: null,
  rejectionDetail: null,
  supplierRegistration: null,
  protheusSupplierCode: null,
  protheusSupplierStore: null,
  documentTypeConfirmed: null,
  decidedById: null,
  decidedAt: null,
};

function sameFields(a: ExpenseFields, b: ExpenseFields): boolean {
  return (Object.keys(a) as Array<keyof ExpenseFields>).every((key) => a[key] === b[key]);
}

/**
 * Agregado "Solicitação de Recarga de Cartão Pré-pago".
 * Fluxo: Solicitante → Contábil → Fiscal → Financeiro. Quem abriu a solicitação não atua nas etapas seguintes.
 * Notas aceitas pelo Fiscal ficam travadas; no reenvio, só as notas não aceitas voltam para análise.
 */
export class PrepaidCardTopup {
  private events: TopupEvent[] = [];

  private constructor(private readonly state: TopupState) {}

  static restore(state: TopupState): PrepaidCardTopup {
    return new PrepaidCardTopup(state);
  }

  static createDraft(requesterId: string, payload: TopupPayload): PrepaidCardTopup {
    const { expenses, ...header } = payload;
    const topup = new PrepaidCardTopup({
      id: null,
      requesterId,
      status: 'DRAFT',
      header,
      expenses: expenses.map(({ id: _ignored, ...fields }) => ({
        id: null,
        fields,
        accountingAccount: null,
        fiscal: { ...PENDING_FISCAL },
      })),
      accounting: { document: null, date: null, notes: null, accountedById: null, accountedAt: null },
      returnReason: null,
      returnedFrom: null,
      topup: { amount: null, date: null, justification: null, byId: null },
      receiptAttachmentIds: [],
      submittedAt: null,
      completedAt: null,
      version: null,
    });
    topup.events.push({ type: 'created' });
    return topup;
  }

  get snapshot(): Readonly<TopupState> {
    return this.state;
  }

  pullEvents(): TopupEvent[] {
    const pending = this.events;
    this.events = [];
    return pending;
  }

  /** Payload equivalente ao do formulário (usado para validar o envio com as regras do contrato). */
  toPayload(): TopupPayload {
    return {
      ...this.state.header,
      expenses: this.state.expenses.map((expense) => ({ id: expense.id, ...expense.fields })),
    };
  }

  // ---------- Etapa 1: Solicitante ----------

  updateDraft(actorId: string, payload: TopupPayload): void {
    this.assertRequester(actorId);
    this.assertStatus(EDITABLE_STATUSES);
    const { expenses, ...header } = payload;
    const currentById = new Map(
      this.state.expenses.flatMap((expense) => (expense.id ? [[expense.id, expense] as const] : [])),
    );
    const incomingIds = new Set(expenses.flatMap((expense) => (expense.id ? [expense.id] : [])));
    for (const current of this.state.expenses) {
      if (current.fiscal.status === 'ACCEPTED' && current.id && !incomingIds.has(current.id)) {
        throw new TopupValidationError('accepted-expense-locked', 'Notas aceitas pelo Fiscal não podem ser removidas');
      }
    }
    const nextExpenses = expenses.map(({ id, ...fields }): TopupExpenseState => {
      if (!id) {
        return { id: null, fields, accountingAccount: null, fiscal: { ...PENDING_FISCAL } };
      }
      const current = currentById.get(id);
      if (!current) {
        throw new TopupValidationError('expense-not-found', 'Uma das linhas não pertence a esta solicitação. Recarregue a página.');
      }
      if (current.fiscal.status === 'ACCEPTED' && !sameFields(current.fields, fields)) {
        throw new TopupValidationError('accepted-expense-locked', 'Notas aceitas pelo Fiscal não podem ser alteradas');
      }
      return { ...current, fields };
    });
    this.state.header = header;
    this.state.expenses = nextExpenses;
    this.events.push({ type: 'updated' });
  }

  submit(actorId: string, now: Date): void {
    this.assertRequester(actorId);
    this.assertStatus(EDITABLE_STATUSES);
    const issue = topupSubmissionIssues(this.toPayload())[0];
    if (issue) {
      throw new TopupValidationError('topup-incomplete', issue.message);
    }
    const isResubmission = this.state.submittedAt !== null;
    // Só as notas não aceitas voltam para Contábil e Fiscal; as aceitas ficam travadas.
    let reviewedCount = 0;
    this.state.expenses = this.state.expenses.map((expense) => {
      if (expense.fiscal.status === 'ACCEPTED') {
        return expense;
      }
      reviewedCount += 1;
      return { ...expense, fiscal: { ...PENDING_FISCAL } };
    });
    this.state.status = 'PENDING_ACCOUNTING';
    this.state.returnReason = null;
    this.state.returnedFrom = null;
    this.state.submittedAt = now;
    this.events.push({ type: 'submitted', isResubmission, reviewedCount });
  }

  cancel(actor: { userId: string; isAdminEditor: boolean }, comment: string | null): void {
    const isRequester = actor.userId === this.state.requesterId;
    const canAsRequester = isRequester && EDITABLE_STATUSES.includes(this.state.status);
    const canAsAdmin = actor.isAdminEditor && ADMIN_CANCELABLE_STATUSES.includes(this.state.status);
    if (!canAsRequester && !canAsAdmin) {
      throw new TopupStatusError('Esta solicitação não pode mais ser cancelada');
    }
    this.state.status = 'CANCELED';
    this.events.push({ type: 'canceled', comment, byAdmin: !isRequester });
  }

  // ---------- Etapa 2: Contábil ----------

  concludeAccounting(
    actorId: string,
    input: {
      document: string;
      date: string;
      notes: string | null;
      expenses: Array<{ id: string; accountingAccount: string; costCenterId: string }>;
    },
    now: Date,
  ): void {
    this.assertNotRequester(actorId);
    this.assertStatus(['PENDING_ACCOUNTING']);
    const pendingIds = this.pendingExpenseIds();
    const inputIds = new Set(input.expenses.map((expense) => expense.id));
    if (inputIds.size !== input.expenses.length || pendingIds.length !== inputIds.size || pendingIds.some((id) => !inputIds.has(id))) {
      throw new TopupValidationError('accounting-expenses-mismatch', 'Informe a conta contábil de todas as notas em análise');
    }
    const byId = new Map(input.expenses.map((expense) => [expense.id, expense]));
    this.state.expenses = this.state.expenses.map((expense) => {
      const entry = expense.id ? byId.get(expense.id) : undefined;
      return entry
        ? { ...expense, accountingAccount: entry.accountingAccount, fields: { ...expense.fields, costCenterId: entry.costCenterId } }
        : expense;
    });
    this.state.accounting = { document: input.document, date: input.date, notes: input.notes, accountedById: actorId, accountedAt: now };
    this.state.status = 'PENDING_FISCAL';
    this.events.push({ type: 'accounting-concluded' });
  }

  returnFromAccounting(actorId: string, reason: string): void {
    this.assertNotRequester(actorId);
    this.assertStatus(['PENDING_ACCOUNTING']);
    this.state.status = 'RETURNED';
    this.state.returnReason = reason;
    this.state.returnedFrom = 'ACCOUNTING';
    this.events.push({ type: 'returned', origin: 'ACCOUNTING', reason });
  }

  // ---------- Etapa 3: Fiscal ----------

  concludeFiscal(actorId: string, decisions: FiscalDecision[], now: Date): void {
    this.assertNotRequester(actorId);
    this.assertStatus(['PENDING_FISCAL']);
    const pendingIds = this.pendingExpenseIds();
    const byId = new Map(decisions.map((decision) => [decision.expenseId, decision]));
    if (byId.size !== decisions.length || pendingIds.length !== byId.size || pendingIds.some((id) => !byId.has(id))) {
      throw new TopupValidationError('fiscal-decisions-mismatch', 'Aceite ou rejeite todas as notas em análise');
    }
    let rejectedCount = 0;
    this.state.expenses = this.state.expenses.map((expense) => {
      const decision = expense.id ? byId.get(expense.id) : undefined;
      if (!decision) {
        return expense;
      }
      const isAccepted = decision.decision === 'ACCEPT';
      if (isAccepted && !(decision.supplierRegistration && decision.protheusSupplierCode && decision.protheusSupplierStore)) {
        throw new TopupValidationError('supplier-not-registered', 'Informe código e loja do fornecedor no Protheus para aceitar a nota');
      }
      if (!isAccepted && !decision.rejectionReason) {
        throw new TopupValidationError('rejection-reason-required', 'Selecione o motivo da rejeição');
      }
      rejectedCount += isAccepted ? 0 : 1;
      return {
        ...expense,
        fiscal: {
          status: isAccepted ? 'ACCEPTED' : 'REJECTED',
          rejectionReason: isAccepted ? null : decision.rejectionReason,
          rejectionDetail: isAccepted ? null : decision.rejectionDetail,
          supplierRegistration: decision.supplierRegistration,
          protheusSupplierCode: decision.protheusSupplierCode,
          protheusSupplierStore: decision.protheusSupplierStore,
          documentTypeConfirmed: decision.documentType,
          decidedById: actorId,
          decidedAt: now,
        },
      };
    });
    this.events.push({ type: 'fiscal-concluded', acceptedCount: decisions.length - rejectedCount, rejectedCount });
    if (rejectedCount > 0) {
      const reason = `${rejectedCount} nota(s) rejeitada(s) pelo Fiscal. Corrija ou remova as notas rejeitadas e reenvie.`;
      this.state.status = 'RETURNED';
      this.state.returnReason = reason;
      this.state.returnedFrom = 'FISCAL';
      this.events.push({ type: 'returned', origin: 'FISCAL', reason });
      return;
    }
    this.state.status = 'PENDING_TOPUP';
  }

  // ---------- Etapa 4: Financeiro ----------

  registerTopup(
    actorId: string,
    input: { amount: string; date: string; justification: string | null; receiptAttachmentIds: string[] },
  ): void {
    this.assertNotRequester(actorId);
    this.assertStatus(['PENDING_TOPUP']);
    const amount = Money.fromDecimalString(input.amount);
    if (!amount.isPositive()) {
      throw new TopupValidationError('topup-amount', 'O valor recarregado deve ser maior que zero');
    }
    const requested = this.state.header.requestedAmount;
    const isDifferent = requested !== null && !Money.fromDecimalString(requested).equals(amount);
    if (isDifferent && (input.justification?.length ?? 0) < JUSTIFICATION_MIN) {
      throw new TopupValidationError(
        'topup-justification',
        `O valor recarregado é diferente do solicitado: justifique (mínimo de ${JUSTIFICATION_MIN} caracteres)`,
      );
    }
    if (input.receiptAttachmentIds.length === 0) {
      throw new TopupValidationError('topup-receipt', 'Anexe o comprovante da recarga');
    }
    this.state.topup = { amount: amount.toDecimalString(), date: input.date, justification: input.justification, byId: actorId };
    this.state.receiptAttachmentIds = input.receiptAttachmentIds;
    this.state.status = 'TOPUP_SCHEDULED';
    this.events.push({ type: 'topup-registered' });
  }

  // ---------- Regras auxiliares ----------

  private pendingExpenseIds(): string[] {
    return this.state.expenses.flatMap((expense) => (expense.fiscal.status === 'PENDING' && expense.id ? [expense.id] : []));
  }

  private assertRequester(actorId: string): void {
    if (actorId !== this.state.requesterId) {
      throw new AccessDeniedError('Somente o solicitante pode alterar esta solicitação');
    }
  }

  private assertNotRequester(actorId: string): void {
    if (actorId === this.state.requesterId) {
      throw new TopupSelfApprovalError();
    }
  }

  private assertStatus(allowed: readonly TopupStatus[]): void {
    if (!allowed.includes(this.state.status)) {
      throw new TopupStatusError();
    }
  }
}

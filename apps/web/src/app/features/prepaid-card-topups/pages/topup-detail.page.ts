import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, resource, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  cancelTopupSchema,
  FISCAL_REJECTION_REASON_LABELS,
  type AccountingConclusionRequest,
  type FiscalConclusionRequest,
  type ScheduledMessageRequest,
  type TopupPayload,
  type TopupRegistrationRequest,
} from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { StatusBadge } from '../../../shared/components/status-badge';
import { textLimits } from '../../../shared/forms/contract-limits';
import { DateTimeBrPipe } from '../../../shared/pipes';
import { RequestHistory } from '../../requests/components/request-history';
import { AccountingPanel, FiscalPanel, MessagePanel, TopupPanel } from '../components/stage-panels';
import { ExpenseReviewInfo, TopupForm } from '../components/topup-form';
import { formFromTopup } from '../components/topup-form.model';
import { TopupView } from '../components/topup-view';
import { TopupsApi } from '../data-access/topups.api';

const RETURNED_FROM_LABELS = { ACCOUNTING: 'Contábil', FISCAL: 'Fiscal' } as const;

@Component({
  selector: 'app-topup-detail-page',
  imports: [
    RouterLink,
    StatusBadge,
    DateTimeBrPipe,
    RequestHistory,
    TopupView,
    TopupForm,
    AccountingPanel,
    FiscalPanel,
    TopupPanel,
    MessagePanel,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './topup-detail.page.html',
  styles: `
    .detail-layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
    .detail-main { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
    @media (max-width: 1100px) { .detail-layout { grid-template-columns: 1fr; } }
    .meta { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; color: var(--color-text-muted); }
    dialog textarea { min-height: 100px; }
  `,
})
export class TopupDetailPage {
  readonly id = input.required<string>();
  protected readonly session = inject(SessionStore);
  private readonly api = inject(TopupsApi);
  private readonly toast = inject(ToastService);

  protected readonly detail = resource({ params: () => this.id(), loader: ({ params }) => this.api.detail(params) });
  protected readonly topup = computed(() => this.detail.value()?.topup ?? null);
  private readonly needsOptions = computed(() => {
    const permissions = this.topup()?.permissions;
    return permissions ? permissions.canEdit || permissions.canAccount : false;
  });
  protected readonly formOptions = resource({
    params: () => (this.needsOptions() ? true : undefined),
    loader: () => this.api.formOptions(),
  });
  protected readonly isBusy = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly cancelComment = signal('');
  protected readonly cancelCommentMax = textLimits(cancelTopupSchema.shape.comment).max ?? null;
  private readonly cancelDialog = viewChild<ElementRef<HTMLDialogElement>>('cancelDialog');
  private topupIdempotencyKey = crypto.randomUUID();

  protected readonly returnedFromLabels = RETURNED_FROM_LABELS;
  protected readonly editForm = computed(() => {
    const topup = this.topup();
    return topup ? formFromTopup(topup) : null;
  });
  protected readonly initialAttachments = computed(() => {
    const topup = this.topup();
    if (!topup) {
      return [];
    }
    return [
      ...(topup.balanceAttachment ? [topup.balanceAttachment] : []),
      ...topup.statementAttachments,
      ...topup.expenses.flatMap((expense) => (expense.attachment ? [expense.attachment] : [])),
    ];
  });
  protected readonly review = computed<Record<string, ExpenseReviewInfo>>(() => {
    const topup = this.topup();
    const result: Record<string, ExpenseReviewInfo> = {};
    for (const expense of topup?.expenses ?? []) {
      result[expense.id] = {
        fiscalStatus: expense.fiscalStatus,
        rejection: expense.rejectionReason
          ? [FISCAL_REJECTION_REASON_LABELS[expense.rejectionReason], expense.rejectionDetail].filter(Boolean).join(': ')
          : null,
      };
    }
    return result;
  });
  protected readonly hasMessagePanel = computed(() => {
    const topup = this.topup();
    return !!topup?.permissions.canManageMessage && topup.status === 'TOPUP_SCHEDULED';
  });

  // ---------- Etapa 1 ----------

  protected saveDraft(payload: TopupPayload): Promise<void> {
    return this.run(() => this.api.update(this.id(), payload), 'Rascunho salvo.');
  }

  protected submitDraft(payload: TopupPayload): Promise<void> {
    return this.run(async () => {
      await this.api.update(this.id(), payload);
      await this.api.submit(this.id(), payload);
    }, 'Solicitação enviada para o Contábil.');
  }

  protected openCancel(): void {
    this.cancelComment.set('');
    this.cancelDialog()?.nativeElement.showModal();
  }

  protected closeCancel(): void {
    this.cancelDialog()?.nativeElement.close();
  }

  protected async confirmCancel(): Promise<void> {
    this.closeCancel();
    await this.run(() => this.api.cancel(this.id(), this.cancelComment().trim() || null), 'Solicitação cancelada.');
  }

  // ---------- Etapas 2 a 4 ----------

  protected concludeAccounting(body: AccountingConclusionRequest): Promise<void> {
    return this.run(() => this.api.concludeAccounting(this.id(), body), 'Lançamento contábil concluído. Enviado ao Fiscal.');
  }

  protected returnToRequester(reason: string): Promise<void> {
    return this.run(() => this.api.returnToRequester(this.id(), reason), 'Solicitação devolvida ao solicitante.');
  }

  protected concludeFiscal(body: FiscalConclusionRequest): Promise<void> {
    const hasRejection = body.expenses.some((expense) => expense.decision === 'REJECT');
    return this.run(
      () => this.api.concludeFiscal(this.id(), body),
      hasRejection ? 'Análise concluída: solicitação devolvida ao solicitante.' : 'Análise fiscal concluída. Enviado ao Financeiro.',
    );
  }

  protected async registerTopup(body: TopupRegistrationRequest): Promise<void> {
    await this.run(() => this.api.registerTopup(this.id(), body, this.topupIdempotencyKey), 'Recarga registrada e mensagem agendada.');
    this.topupIdempotencyKey = crypto.randomUUID();
  }

  protected saveMessage(body: ScheduledMessageRequest): Promise<void> {
    return this.run(() => this.api.updateMessage(this.id(), body), 'Mensagem atualizada.');
  }

  protected cancelMessage(): Promise<void> {
    return this.run(() => this.api.cancelMessage(this.id()), 'Mensagem cancelada.');
  }

  /** Executa a ação, recarrega a tela e atualiza o contador da fila. */
  private async run(action: () => Promise<void>, successMessage: string): Promise<void> {
    if (this.isBusy()) {
      return;
    }
    this.isBusy.set(true);
    this.actionError.set(null);
    try {
      await action();
      this.toast.success(successMessage);
      this.detail.reload();
      void this.session.refreshTopupQueue();
    } catch (error) {
      this.actionError.set(problemMessage(error));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      this.isBusy.set(false);
    }
  }
}

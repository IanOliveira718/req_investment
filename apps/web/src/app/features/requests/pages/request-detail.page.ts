import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { cancelRequestSchema, decideStepRequestSchema, InvestmentRequestPayload } from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { StatusBadge } from '../../../shared/components/status-badge';
import { applyFieldLimits } from '../../../shared/forms/contract-limits';
import { DateTimeBrPipe } from '../../../shared/pipes';
import { RequestForm } from '../components/request-form';
import { formFromRequest } from '../components/request-form.model';
import { ApprovalTimeline, RequestHistory } from '../components/request-history';
import { RequestView } from '../components/request-view';
import { RequestsApi } from '../data-access/requests.api';

type Decision = 'APPROVE' | 'REJECT';

@Component({
  selector: 'app-request-detail-page',
  imports: [RouterLink, FormField, StatusBadge, DateTimeBrPipe, RequestView, RequestForm, ApprovalTimeline, RequestHistory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './request-detail.page.html',
  styles: `
    .detail-layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
    @media (max-width: 1100px) { .detail-layout { grid-template-columns: 1fr; } }
    .decision textarea { min-height: 100px; }
    .decision .actions { justify-content: stretch; }
    .decision .actions .btn { flex: 1; }
  `,
})
export class RequestDetailPage {
  readonly id = input.required<string>();
  protected readonly session = inject(SessionStore);
  private readonly api = inject(RequestsApi);
  private readonly toast = inject(ToastService);

  protected readonly detail = resource({ params: () => this.id(), loader: ({ params }) => this.api.detail(params) });
  protected readonly formOptions = resource({
    params: () => (this.isEditing() ? true : undefined),
    loader: () => this.api.formOptions(),
  });
  protected readonly isEditing = signal(false);
  protected readonly isBusy = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly comments = signal({ decision: '', cancel: '' });
  protected readonly commentsForm = form(this.comments, (path) => {
    applyFieldLimits(path.decision, decideStepRequestSchema.shape.comment);
    applyFieldLimits(path.cancel, cancelRequestSchema.shape.comment);
  });
  protected readonly commentError = signal<string | null>(null);
  private readonly cancelDialog = viewChild<ElementRef<HTMLDialogElement>>('cancelDialog');

  protected readonly decidableSteps = computed(() => {
    const request = this.detail.value()?.request;
    if (!request) {
      return [];
    }
    return request.steps.filter((step) => request.permissions.decidableAreaIds.includes(step.area.id) && step.status === 'PENDING');
  });
  protected readonly editInitialValue = computed(() => {
    const request = this.detail.value()?.request;
    return request ? formFromRequest(request) : null;
  });

  protected async decide(areaId: string, decision: Decision): Promise<void> {
    const body = { areaId, decision, comment: this.comments().decision.trim() || null };
    const validation = decideStepRequestSchema.safeParse(body);
    if (!validation.success) {
      this.commentError.set(validation.error.issues[0]?.message ?? 'Verifique o comentário');
      return;
    }
    await this.run(async () => {
      await this.api.decide(this.id(), validation.data);
      this.comments.update((current) => ({ ...current, decision: '' }));
      this.toast.success(decision === 'APPROVE' ? 'Aprovação registrada.' : 'Rejeição registrada.');
    });
  }

  protected async saveEdit(payload: InvestmentRequestPayload): Promise<void> {
    await this.run(async () => {
      await this.api.update(this.id(), payload);
      this.isEditing.set(false);
      this.toast.success('Alterações salvas. O solicitante será avisado por e-mail.');
    });
  }

  protected openCancelDialog(): void {
    this.cancelDialog()?.nativeElement.showModal();
  }

  protected closeCancelDialog(): void {
    this.cancelDialog()?.nativeElement.close();
  }

  protected async confirmCancel(): Promise<void> {
    this.closeCancelDialog();
    await this.run(async () => {
      await this.api.cancel(this.id(), this.comments().cancel.trim() || null);
      this.toast.success('Solicitação cancelada.');
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.isBusy.set(true);
    this.actionError.set(null);
    this.commentError.set(null);
    try {
      await action();
      this.detail.reload();
      void this.session.refreshPendingApprovals();
    } catch (error) {
      this.actionError.set(problemMessage(error));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      this.isBusy.set(false);
    }
  }
}

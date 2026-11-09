import { ChangeDetectionStrategy, Component, inject, resource, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { InvestmentRequestPayload } from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { RequestForm } from '../components/request-form';
import { emptyRequestForm } from '../components/request-form.model';
import { RequestsApi } from '../data-access/requests.api';

@Component({
  selector: 'app-new-request-page',
  imports: [RequestForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <h1>Nova solicitação de investimento</h1>
        <p>Campos com <span class="required-mark">*</span> são obrigatórios. A solicitação segue primeiro para a Controladoria.</p>
      </div>
    </header>
    @if (errorMessage()) {
      <div class="alert alert--error" role="alert">{{ errorMessage() }}</div>
    }
    @if (formOptions.isLoading()) {
      <p aria-busy="true">Carregando formulário…</p>
    } @else if (formOptions.error()) {
      <div class="alert alert--error" role="alert">Não foi possível carregar o formulário. Recarregue a página.</div>
    } @else if (formOptions.value(); as options) {
      <app-request-form
        [options]="options"
        [initialValue]="initialValue"
        [requesterName]="session.me()?.name ?? ''"
        [isSubmitting]="isSubmitting()"
        (submitted)="create($event)"
        (canceled)="cancel()"
      />
    }
  `,
})
export class NewRequestPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(RequestsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly formOptions = resource({ loader: () => this.api.formOptions() });
  protected readonly initialValue = emptyRequestForm();
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  /** Mesma chave em reenvios do mesmo conteúdo: evita duplicidade por duplo clique ou retry. */
  private idempotency: { payload: string; key: string } | null = null;

  protected async create(payload: InvestmentRequestPayload): Promise<void> {
    if (this.isSubmitting()) {
      return;
    }
    const serialized = JSON.stringify(payload);
    if (this.idempotency?.payload !== serialized) {
      this.idempotency = { payload: serialized, key: crypto.randomUUID() };
    }
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const created = await this.api.create(payload, this.idempotency.key);
      this.toast.success(`Solicitação ${created.code} enviada para a Controladoria.`);
      await this.router.navigate(['/solicitacoes', created.id]);
    } catch (error) {
      this.errorMessage.set(problemMessage(error));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected cancel(): void {
    void this.router.navigate(['/solicitacoes']);
  }
}

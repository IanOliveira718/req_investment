import { ChangeDetectionStrategy, Component, inject, resource, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { TopupPayload } from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { TopupForm } from '../components/topup-form';
import { emptyTopupForm } from '../components/topup-form.model';
import { TopupsApi } from '../data-access/topups.api';

@Component({
  selector: 'app-topup-new-page',
  imports: [TopupForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <h1>Nova solicitação de recarga de cartão pré-pago</h1>
        <p>
          Preencha o cartão, anexe saldo e extrato e lance as despesas do período. Você pode salvar como rascunho
          e enviar depois. Fluxo: Contábil → Fiscal → Financeiro.
        </p>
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
      <app-topup-form
        [options]="options"
        [initialValue]="initialValue"
        [isBusy]="isBusy()"
        (saved)="save($event, false)"
        (submitted)="save($event, true)"
        (canceled)="back()"
      />
    }
  `,
})
export class TopupNewPage {
  private readonly session = inject(SessionStore);
  private readonly api = inject(TopupsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly formOptions = resource({ loader: () => this.api.formOptions() });
  protected readonly initialValue = (() => {
    const model = emptyTopupForm();
    model.holderName = this.session.me()?.name ?? '';
    model.expenses = model.expenses.map((row) => ({ ...row, holderName: model.holderName }));
    return model;
  })();
  protected readonly isBusy = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  private readonly idempotencyKey = crypto.randomUUID();
  private createdId: string | null = null;

  /** Cria o rascunho (uma vez, com Idempotency-Key) e, se pedido, envia em seguida. */
  protected async save(payload: TopupPayload, shouldSubmit: boolean): Promise<void> {
    if (this.isBusy()) {
      return;
    }
    this.isBusy.set(true);
    this.errorMessage.set(null);
    try {
      if (!this.createdId) {
        const created = await this.api.create(payload, this.idempotencyKey);
        this.createdId = created.id;
      } else {
        await this.api.update(this.createdId, payload);
      }
      if (shouldSubmit) {
        await this.api.submit(this.createdId, payload);
        this.toast.success('Solicitação enviada para o Contábil.');
      } else {
        this.toast.success('Rascunho salvo.');
      }
      await this.router.navigate(['/recargas-cartao', this.createdId]);
    } catch (error) {
      this.errorMessage.set(problemMessage(error));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      this.isBusy.set(false);
    }
  }

  protected back(): void {
    void this.router.navigate(['/recargas-cartao']);
  }
}

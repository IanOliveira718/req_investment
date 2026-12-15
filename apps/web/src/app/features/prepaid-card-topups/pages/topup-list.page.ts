import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TOPUP_STATUS_LABELS, TOPUP_STATUSES, type TopupStatus, type TopupSummaryDto } from '@reqinv/contracts';
import { problemMessage } from '../../../core/http/problem';
import { StatusBadge } from '../../../shared/components/status-badge';
import { BrlPipe, DateBrPipe } from '../../../shared/pipes';
import { TopupListScope, TopupsApi } from '../data-access/topups.api';

const TITLES: Record<TopupListScope, { title: string; description: string }> = {
  mine: { title: 'Minhas recargas de cartão', description: 'Solicitações de recarga de cartão pré-pago abertas por você.' },
  queue: { title: 'Fila da minha área', description: 'Recargas aguardando a sua área (Contábil, Fiscal ou Financeiro).' },
  all: { title: 'Todas as recargas de cartão', description: 'Todas as solicitações enviadas (rascunhos de outras pessoas não aparecem).' },
};

/** Listagens da recarga: "Minhas", "Fila da minha área" e "Todas". */
@Component({
  selector: 'app-topup-list-page',
  imports: [RouterLink, StatusBadge, BrlPipe, DateBrPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <h1>{{ heading().title }}</h1>
        <p>{{ heading().description }}</p>
      </div>
      <a routerLink="/recargas-cartao/nova" class="btn btn--primary">Nova recarga</a>
    </header>

    <form class="card filters" (submit)="$event.preventDefault(); load(true)" role="search">
      <div class="field">
        <label for="topup-status">Status</label>
        <select id="topup-status" [value]="status()" (change)="status.set($any($event.target).value)">
          <option value="">Todos</option>
          @for (option of statuses; track option) {
            <option [value]="option">{{ statusLabels[option] }}</option>
          }
        </select>
      </div>
      <button type="submit" class="btn btn--secondary">Filtrar</button>
    </form>

    @if (errorMessage()) {
      <div class="alert alert--error" role="alert">{{ errorMessage() }}</div>
    }

    <section class="card" aria-live="polite" [attr.aria-busy]="isLoading()">
      @if (rows().length === 0 && !isLoading()) {
        <div class="empty-state"><p>Nenhuma solicitação encontrada.</p></div>
      } @else {
        <div class="table-wrapper">
          <table class="table table--stack">
            <caption class="visually-hidden">{{ heading().title }}</caption>
            <thead>
              <tr>
                <th scope="col">Número</th>
                <th scope="col">Data</th>
                @if (scope() !== 'mine') { <th scope="col">Solicitante</th> }
                <th scope="col">Portador</th>
                <th scope="col" class="text-right">Valor solicitado</th>
                <th scope="col" class="text-right">Notas</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <td data-label="Número"><a [routerLink]="['/recargas-cartao', row.id]">{{ row.code }}</a></td>
                  <td data-label="Data" class="nowrap">{{ row.createdAt | dateBr }}</td>
                  @if (scope() !== 'mine') { <td data-label="Solicitante">{{ row.requester.name }}</td> }
                  <td data-label="Portador">{{ row.holderName ?? '—' }}</td>
                  <td data-label="Valor" class="text-right nowrap">{{ row.requestedAmount | brl }}</td>
                  <td data-label="Notas" class="text-right">
                    {{ row.expensesCount }}
                    @if (row.rejectedCount > 0) { <span class="text-muted">({{ row.rejectedCount }} rejeitada(s))</span> }
                  </td>
                  <td data-label="Status"><app-status-badge [status]="row.status" kind="topup" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (nextCursor()) {
          <div class="actions load-more">
            <button type="button" class="btn btn--secondary" (click)="load(false)" [disabled]="isLoading()">
              {{ isLoading() ? 'Carregando…' : 'Carregar mais' }}
            </button>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
    .filters .field { flex: 1 1 200px; }
    .load-more { justify-content: center; margin-top: 16px; }
  `,
})
export class TopupListPage implements OnInit {
  readonly scope = input<TopupListScope>('mine');
  private readonly api = inject(TopupsApi);

  protected readonly heading = computed(() => TITLES[this.scope()]);
  protected readonly statuses = TOPUP_STATUSES;
  protected readonly statusLabels = TOPUP_STATUS_LABELS;
  protected readonly status = signal<TopupStatus | ''>('');
  protected readonly rows = signal<TopupSummaryDto[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.load(true);
  }

  protected async load(reset: boolean): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      const page = await this.api.list({ scope: this.scope(), status: this.status(), cursor: reset ? null : this.nextCursor() });
      this.rows.set(reset ? page.data : [...this.rows(), ...page.data]);
      this.nextCursor.set(page.meta.nextCursor);
    } catch (error) {
      this.errorMessage.set(problemMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }
}

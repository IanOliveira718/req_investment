import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import {
  INVESTMENT_REQUEST_STATUS_LABELS,
  INVESTMENT_REQUEST_STATUSES,
  InvestmentRequestStatus,
  listInvestmentRequestsQuerySchema,
  InvestmentRequestSummaryDto,
} from '@reqinv/contracts';
import { problemMessage } from '../../../core/http/problem';
import { StatusBadge } from '../../../shared/components/status-badge';
import { applyContractLimits } from '../../../shared/forms/contract-limits';
import { BrlPipe, DateBrPipe } from '../../../shared/pipes';
import { RequestsApi } from '../data-access/requests.api';

/** "Minhas solicitações" (scope=mine) e "Todas as solicitações" (admins, scope=all). */
@Component({
  selector: 'app-request-list-page',
  imports: [RouterLink, FormField, StatusBadge, BrlPipe, DateBrPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <h1>{{ scope() === 'all' ? 'Todas as solicitações' : 'Minhas solicitações' }}</h1>
        <p>{{ scope() === 'all' ? 'Visão administrativa de todas as solicitações.' : 'Solicitações de investimento criadas por você.' }}</p>
      </div>
      @if (scope() === 'mine') {
        <a routerLink="/solicitacoes/nova" class="btn btn--primary">Nova solicitação</a>
      }
    </header>

    <form class="card filters" (submit)="applyFilters($event)" role="search">
      <div class="field">
        <label for="filter-status">Status</label>
        <select id="filter-status" [formField]="filterForm.status">
          <option value="">Todos</option>
          @for (option of statuses; track option) {
            <option [value]="option">{{ statusLabels[option] }}</option>
          }
        </select>
      </div>
      <div class="field">
        <label for="filter-search">Número</label>
        <input id="filter-search" type="search" placeholder="Ex.: REQ-2026-000123" [formField]="filterForm.search" />
      </div>
      <button type="submit" class="btn btn--secondary">Filtrar</button>
    </form>

    @if (errorMessage()) {
      <div class="alert alert--error" role="alert">{{ errorMessage() }}</div>
    }

    <section class="card" aria-live="polite" [attr.aria-busy]="isLoading()">
      @if (rows().length === 0 && !isLoading()) {
        <div class="empty-state">
          <p>Nenhuma solicitação encontrada.</p>
        </div>
      } @else {
        <div class="table-wrapper">
          <table class="table table--stack">
            <caption class="visually-hidden">Lista de solicitações</caption>
            <thead>
              <tr>
                <th scope="col">Número</th>
                <th scope="col">Data</th>
                @if (scope() === 'all') { <th scope="col">Solicitante</th> }
                <th scope="col">Área / Centro de custo</th>
                <th scope="col" class="text-right">Valor estimado</th>
                <th scope="col">Status</th>
                <th scope="col">Etapa atual</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <td data-label="Número"><a [routerLink]="['/solicitacoes', row.id]">{{ row.code }}</a></td>
                  <td data-label="Data" class="nowrap">{{ row.createdAt | dateBr }}</td>
                  @if (scope() === 'all') { <td data-label="Solicitante">{{ row.requester.name }}</td> }
                  <td data-label="Área">{{ row.area.name }}<br /><span class="text-muted">{{ row.costCenter.code }} — {{ row.costCenter.name }}</span></td>
                  <td data-label="Valor" class="text-right nowrap">{{ row.estimatedAmount | brl }}</td>
                  <td data-label="Status"><app-status-badge [status]="row.status" /></td>
                  <td data-label="Etapa">{{ currentStep(row) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (nextCursor()) {
          <div class="actions load-more">
            <button type="button" class="btn btn--secondary" (click)="loadMore()" [disabled]="isLoading()">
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
export class RequestListPage implements OnInit {
  readonly scope = input<'mine' | 'all'>('mine');
  private readonly api = inject(RequestsApi);

  protected readonly statuses = INVESTMENT_REQUEST_STATUSES;
  protected readonly statusLabels = INVESTMENT_REQUEST_STATUS_LABELS;
  protected readonly filters = signal<{ status: InvestmentRequestStatus | ''; search: string }>({ status: '', search: '' });
  protected readonly filterForm = form(this.filters, (path) => applyContractLimits(path, listInvestmentRequestsQuerySchema));
  protected readonly rows = signal<InvestmentRequestSummaryDto[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.load(true);
  }

  protected applyFilters(event: Event): void {
    event.preventDefault();
    void this.load(true);
  }

  protected loadMore(): void {
    void this.load(false);
  }

  protected currentStep(row: InvestmentRequestSummaryDto): string {
    if (row.status === 'PENDING_CONTROLADORIA') {
      return 'Controladoria';
    }
    if (row.status === 'PENDING_AREAS') {
      return row.pendingAreaNames.join(', ') || '—';
    }
    return 'Concluída';
  }

  private async load(reset: boolean): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      const page = await this.api.list({
        scope: this.scope(),
        status: this.filters().status,
        search: this.filters().search,
        cursor: reset ? null : this.nextCursor(),
      });
      this.rows.set(reset ? page.data : [...this.rows(), ...page.data]);
      this.nextCursor.set(page.meta.nextCursor);
    } catch (error) {
      this.errorMessage.set(problemMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }
}

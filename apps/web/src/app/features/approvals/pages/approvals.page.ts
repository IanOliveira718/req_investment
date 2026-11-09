import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ApprovalInboxItemDto } from '@reqinv/contracts';
import { problemMessage } from '../../../core/http/problem';
import { StatusBadge } from '../../../shared/components/status-badge';
import { BrlPipe, DateBrPipe, DateTimeBrPipe } from '../../../shared/pipes';
import { RequestsApi } from '../../requests/data-access/requests.api';

type Tab = 'pending' | 'decided';
const MS_PER_DAY = 86_400_000;

@Component({
  selector: 'app-approvals-page',
  imports: [RouterLink, StatusBadge, BrlPipe, DateBrPipe, DateTimeBrPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <h1>Aprovações</h1>
        <p>Solicitações que dependem das áreas em que você é responsável.</p>
      </div>
    </header>

    <div class="tabs" role="tablist" aria-label="Filtro de aprovações">
      <button type="button" role="tab" [attr.aria-selected]="tab() === 'pending'" (click)="selectTab('pending')">Pendentes</button>
      <button type="button" role="tab" [attr.aria-selected]="tab() === 'decided'" (click)="selectTab('decided')">Decididas por mim</button>
    </div>

    @if (errorMessage()) {
      <div class="alert alert--error" role="alert">{{ errorMessage() }}</div>
    }

    <section class="card" role="tabpanel" [attr.aria-busy]="isLoading()">
      @if (rows().length === 0 && !isLoading()) {
        <div class="empty-state">
          <p>{{ tab() === 'pending' ? 'Nenhuma aprovação pendente. 🎉' : 'Você ainda não decidiu nenhuma solicitação.' }}</p>
        </div>
      } @else {
        <div class="table-wrapper">
          <table class="table table--stack">
            <caption class="visually-hidden">{{ tab() === 'pending' ? 'Aprovações pendentes' : 'Aprovações decididas' }}</caption>
            <thead>
              <tr>
                <th scope="col">Número</th>
                <th scope="col">Solicitante</th>
                <th scope="col">Área solicitante</th>
                <th scope="col">Etapa</th>
                <th scope="col" class="text-right">Valor estimado</th>
                <th scope="col">{{ tab() === 'pending' ? 'Aguardando há' : 'Decidida em' }}</th>
                <th scope="col">Status</th>
                <th scope="col"><span class="visually-hidden">Ação</span></th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.step.id) {
                <tr>
                  <td data-label="Número"><a [routerLink]="['/solicitacoes', row.id]">{{ row.code }}</a></td>
                  <td data-label="Solicitante">{{ row.requester.name }}</td>
                  <td data-label="Área">{{ row.area.name }}</td>
                  <td data-label="Etapa">{{ row.step.stage === 'CONTROLADORIA' ? 'Controladoria' : row.step.area.name }}</td>
                  <td data-label="Valor" class="text-right nowrap">{{ row.estimatedAmount | brl }}</td>
                  <td data-label="Tempo" class="nowrap">
                    @if (tab() === 'pending') {
                      {{ waitingDays(row.step.waitingSince) }} <span class="text-muted">({{ row.step.waitingSince | dateBr }})</span>
                    } @else {
                      {{ row.step.decidedAt | dateTimeBr }}
                    }
                  </td>
                  <td data-label="Status"><app-status-badge [status]="tab() === 'pending' ? row.status : row.step.status" [kind]="tab() === 'pending' ? 'request' : 'step'" /></td>
                  <td data-label="Ação">
                    <a [routerLink]="['/solicitacoes', row.id]" class="btn btn--small" [class.btn--primary]="tab() === 'pending'" [class.btn--secondary]="tab() !== 'pending'">
                      {{ tab() === 'pending' ? 'Analisar' : 'Ver' }}
                    </a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (nextCursor()) {
          <div class="actions load-more">
            <button type="button" class="btn btn--secondary" (click)="load(false)" [disabled]="isLoading()">Carregar mais</button>
          </div>
        }
      }
    </section>
  `,
  styles: `.load-more { justify-content: center; margin-top: 16px; }`,
})
export class ApprovalsPage implements OnInit {
  private readonly api = inject(RequestsApi);
  protected readonly tab = signal<Tab>('pending');
  protected readonly rows = signal<ApprovalInboxItemDto[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.load(true);
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
    void this.load(true);
  }

  protected waitingDays(since: string): string {
    const days = Math.floor((Date.now() - new Date(since).getTime()) / MS_PER_DAY);
    if (days <= 0) {
      return 'hoje';
    }
    return days === 1 ? '1 dia' : `${days} dias`;
  }

  protected async load(reset: boolean): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      const page = await this.api.approvals(this.tab(), reset ? null : this.nextCursor());
      this.rows.set(reset ? page.data : [...this.rows(), ...page.data]);
      this.nextCursor.set(page.meta.nextCursor);
    } catch (error) {
      this.errorMessage.set(problemMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }
}

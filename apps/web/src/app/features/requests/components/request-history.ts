import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AUDIT_ACTION_LABELS, ApprovalStepDto, InvestmentRequestHistoryEntryDto } from '@reqinv/contracts';
import { StatusBadge } from '../../../shared/components/status-badge';
import { DateTimeBrPipe } from '../../../shared/pipes';

/** Etapas de aprovação (linha do tempo). */
@Component({
  selector: 'app-approval-timeline',
  imports: [StatusBadge, DateTimeBrPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="timeline">
      @for (step of steps(); track step.id) {
        <li [class]="'timeline__item timeline__item--' + step.status">
          <div class="timeline__head">
            <strong>{{ step.stage === 'CONTROLADORIA' ? 'Controladoria' : step.area.name }}</strong>
            <app-status-badge [status]="step.status" kind="step" />
          </div>
          @if (step.decidedBy) {
            <span class="text-muted">{{ step.decidedBy.name }} · {{ step.decidedAt | dateTimeBr }}</span>
          }
          @if (step.comment) {
            <blockquote>{{ step.comment }}</blockquote>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .timeline { list-style: none; margin: 0; padding: 0; }
    .timeline__item { position: relative; padding: 0 0 16px 20px; border-left: 3px solid var(--color-border); margin-left: 6px; }
    .timeline__item::before { content: ''; position: absolute; left: -8px; top: 4px; width: 13px; height: 13px; border-radius: 50%; background: var(--color-border); }
    .timeline__item--APPROVED { border-left-color: var(--color-success); }
    .timeline__item--APPROVED::before { background: var(--color-success); }
    .timeline__item--REJECTED::before { background: var(--color-danger); }
    .timeline__item--PENDING::before { background: #f79009; }
    .timeline__head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    blockquote { margin: 6px 0 0; padding: 8px 12px; background: var(--color-background); border-radius: 6px; white-space: pre-wrap; }
  `,
})
export class ApprovalTimeline {
  readonly steps = input.required<ApprovalStepDto[]>();
}

/** Histórico de alterações com antes → depois por campo. */
@Component({
  selector: 'app-request-history',
  imports: [DateTimeBrPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entries().length === 0) {
      <p class="text-muted">Sem registros.</p>
    }
    <ol class="history">
      @for (entry of entries(); track entry.id) {
        <li>
          <div class="history__head">
            <strong>{{ actionLabel(entry.action) }}</strong>
            <span class="text-muted">{{ entry.actor?.name ?? 'Sistema' }} · {{ entry.createdAt | dateTimeBr }}</span>
          </div>
          @if (entry.comment) {
            <p class="history__comment">“{{ entry.comment }}”</p>
          }
          @if (entry.changes.length > 0) {
            <div class="table-wrapper">
              <table class="table">
                <caption class="visually-hidden">Campos alterados</caption>
                <thead><tr><th scope="col">Campo</th><th scope="col">Antes</th><th scope="col">Depois</th></tr></thead>
                <tbody>
                  @for (change of entry.changes; track change.field) {
                    <tr>
                      <td>{{ change.label }}</td>
                      <td class="before">{{ change.before ?? '—' }}</td>
                      <td class="after">{{ change.after ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .history { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 16px; }
    .history li { border-bottom: 1px solid #e5e7eb; padding-bottom: 12px; }
    .history__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
    .history__comment { margin: 6px 0; font-style: italic; }
    .before { color: var(--color-text-muted); text-decoration: line-through; }
    .after { font-weight: 600; }
  `,
})
export class RequestHistory {
  readonly entries = input.required<InvestmentRequestHistoryEntryDto[]>();

  protected actionLabel(action: string): string {
    return AUDIT_ACTION_LABELS[action] ?? action;
  }
}

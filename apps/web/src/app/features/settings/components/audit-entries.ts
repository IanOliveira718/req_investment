import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AUDIT_ACTION_LABELS, AuditLogDto } from '@reqinv/contracts';
import { DateTimeBrPipe } from '../../../shared/pipes';

/** Lista de registros de auditoria (quem, o quê, quando) com antes → depois. */
@Component({
  selector: 'app-audit-entries',
  imports: [DateTimeBrPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entries().length === 0) {
      <p class="text-muted">Nenhum registro.</p>
    }
    <ol class="entries">
      @for (entry of entries(); track entry.id) {
        <li>
          <div class="entries__head">
            <strong>{{ label(entry.action) }}</strong>
            <span class="text-muted">{{ entry.actor?.name ?? 'Sistema' }} · {{ entry.createdAt | dateTimeBr }}</span>
          </div>
          @if (entry.comment) {
            <p class="entries__comment">“{{ entry.comment }}”</p>
          }
          @if (entry.changes.length) {
            <ul class="changes">
              @for (change of entry.changes; track change.field) {
                <li>
                  <span class="changes__label">{{ change.label }}:</span>
                  <span class="before">{{ change.before ?? '—' }}</span> → <strong>{{ change.after ?? '—' }}</strong>
                </li>
              }
            </ul>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .entries { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .entries > li { border-bottom: 1px solid #e5e7eb; padding-bottom: 10px; }
    .entries__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
    .entries__comment { margin: 4px 0; font-style: italic; }
    .changes { margin: 6px 0 0; padding-left: 18px; font-size: 0.9rem; }
    .changes__label { color: var(--color-text-muted); }
    .before { text-decoration: line-through; color: var(--color-text-muted); }
  `,
})
export class AuditEntries {
  readonly entries = input.required<AuditLogDto[]>();

  protected label(action: string): string {
    return AUDIT_ACTION_LABELS[action] ?? action;
  }
}

/** Converte issues do Zod em mensagens para exibir no topo do formulário. */
export function issueMessages(issues: ReadonlyArray<{ message: string }>): string[] {
  return [...new Set(issues.map((issue) => issue.message))];
}

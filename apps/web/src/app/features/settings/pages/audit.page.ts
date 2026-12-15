import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { AUDIT_ENTITY_TYPES, AuditEntityType, AuditLogDto } from '@reqinv/contracts';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { AuditEntries } from '../components/audit-entries';
import { SettingsApi } from '../data-access/settings.api';

const ENTITY_LABELS: Record<AuditEntityType, string> = {
  USER: 'Usuários',
  INVESTMENT_REQUEST: 'Solicitações',
  AREA: 'Áreas',
  DIRECTORATE: 'Diretorias',
  COST_CENTER: 'Centros de custo',
  LOOKUP_OPTION: 'Listas do formulário',
  PREPAID_CARD_TOPUP: 'Recargas de cartão pré-pago',
};

/** Trilha de auditoria geral (somente leitura para todos os admins). */
@Component({
  selector: 'app-audit-page',
  imports: [FormField, AuditEntries],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <form class="filters" (submit)="apply($event)">
        <div class="field">
          <label for="audit-entity">Tipo de registro</label>
          <select id="audit-entity" [formField]="filterForm.entityType">
            <option value="">Todos</option>
            @for (type of entityTypes; track type) {
              <option [value]="type">{{ entityLabels[type] }}</option>
            }
          </select>
        </div>
        <button type="submit" class="btn btn--secondary">Filtrar</button>
      </form>
      <app-audit-entries [entries]="entries()" />
      @if (nextCursor()) {
        <div class="actions load-more">
          <button type="button" class="btn btn--secondary" (click)="load(false)" [disabled]="isLoading()">Carregar mais</button>
        </div>
      }
    </section>
  `,
  styles: `
    .filters { display: flex; gap: 12px; align-items: flex-end; margin-bottom: 16px; flex-wrap: wrap; }
    .filters .field { flex: 0 1 280px; }
    .load-more { justify-content: center; margin-top: 16px; }
  `,
})
export class AuditPage implements OnInit {
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  protected readonly entityTypes = AUDIT_ENTITY_TYPES;
  protected readonly entityLabels = ENTITY_LABELS;
  protected readonly filter = signal<{ entityType: AuditEntityType | '' }>({ entityType: '' });
  protected readonly filterForm = form(this.filter);
  protected readonly entries = signal<AuditLogDto[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly isLoading = signal(false);

  ngOnInit(): void {
    void this.load(true);
  }

  protected apply(event: Event): void {
    event.preventDefault();
    void this.load(true);
  }

  protected async load(reset: boolean): Promise<void> {
    this.isLoading.set(true);
    try {
      const page = await this.api.auditLogs({
        entityType: this.filter().entityType || undefined,
        cursor: reset ? null : this.nextCursor(),
      });
      this.entries.set(reset ? page.data : [...this.entries(), ...page.data]);
      this.nextCursor.set(page.meta.nextCursor);
    } catch (error) {
      this.toast.error(problemMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }
}

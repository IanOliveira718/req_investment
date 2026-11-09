import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, resource, signal, viewChild } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import {
  LOOKUP_TYPE_LABELS,
  LOOKUP_TYPES,
  LookupOptionDto,
  LookupType,
  upsertLookupOptionRequestSchema,
} from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { issueMessages } from '../components/audit-entries';
import { SettingsApi } from '../data-access/settings.api';

/** Listas de seleção do formulário (característica, indicadores, descrição do bem/pedido). */
@Component({
  selector: 'app-lookups-page',
  imports: [FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabs" role="tablist" aria-label="Listas">
      @for (type of types; track type) {
        <button type="button" role="tab" [attr.aria-selected]="selectedType() === type" (click)="selectedType.set(type)">{{ typeLabels[type] }}</button>
      }
    </div>
    <section class="card" role="tabpanel">
      <div class="card__title">
        <h2>{{ typeLabels[selectedType()] }}</h2>
        @if (session.canAdminEdit()) {
          <button type="button" class="btn btn--primary btn--small" (click)="open(null)">Nova opção</button>
        }
      </div>
      <p class="field__hint">Opções inativas deixam de aparecer no formulário, mas continuam nas solicitações antigas.</p>
      <table class="table table--stack">
        <thead><tr><th scope="col">Ordem</th><th scope="col">Texto</th><th scope="col">Situação</th><th scope="col"><span class="visually-hidden">Ações</span></th></tr></thead>
        <tbody>
          @for (option of visibleOptions(); track option.id) {
            <tr>
              <td data-label="Ordem">{{ option.sortOrder }}</td>
              <td data-label="Texto">{{ option.label }}</td>
              <td data-label="Situação">{{ option.isActive ? 'Ativa' : 'Inativa' }}</td>
              <td data-label="Ações">
                @if (session.canAdminEdit()) {
                  <button type="button" class="btn btn--link" (click)="open(option)">Editar</button>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="text-muted">Nenhuma opção cadastrada.</td></tr>
          }
        </tbody>
      </table>
    </section>

    <dialog #dialog aria-labelledby="lookup-title">
      <h2 id="lookup-title">{{ editing() ? 'Editar opção' : 'Nova opção' }} — {{ typeLabels[selectedType()] }}</h2>
      @if (errors().length) {
        <div class="alert alert--error" role="alert"><ul>@for (message of errors(); track message) {<li>{{ message }}</li>}</ul></div>
      }
      <form class="stack" (submit)="save($event)" novalidate>
        <div class="field">
          <label for="lookup-label">Texto<span class="required-mark" aria-hidden="true">*</span></label>
          <input id="lookup-label" type="text" [formField]="editorForm.label" />
        </div>
        <div class="field">
          <label for="lookup-order">Ordem de exibição</label>
          <input id="lookup-order" type="number" [formField]="editorForm.sortOrder" />
        </div>
        <label class="checkbox"><input type="checkbox" [formField]="editorForm.isActive" /> Ativa</label>
        <div class="actions">
          <button type="button" class="btn btn--secondary" (click)="dialog.close()">Cancelar</button>
          <button type="submit" class="btn btn--primary">Salvar</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `.stack { display: flex; flex-direction: column; gap: 14px; }`,
})
export class LookupsPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly types = LOOKUP_TYPES;
  protected readonly typeLabels = LOOKUP_TYPE_LABELS;
  protected readonly selectedType = signal<LookupType>('INVESTMENT_CHARACTERISTIC');
  protected readonly options = resource({ loader: () => this.api.lookupOptions() });
  protected readonly visibleOptions = computed(() =>
    (this.options.value() ?? []).filter((option) => option.type === this.selectedType()),
  );
  protected readonly editing = signal<LookupOptionDto | null>(null);
  protected readonly editor = signal({ label: '', sortOrder: 0, isActive: true });
  protected readonly editorForm = form(this.editor);
  protected readonly errors = signal<string[]>([]);

  protected open(option: LookupOptionDto | null): void {
    this.editing.set(option);
    this.editor.set({
      label: option?.label ?? '',
      sortOrder: option?.sortOrder ?? this.visibleOptions().length,
      isActive: option?.isActive ?? true,
    });
    this.errors.set([]);
    this.dialog().nativeElement.showModal();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const parsed = upsertLookupOptionRequestSchema.safeParse({ ...this.editor(), type: this.selectedType() });
    if (!parsed.success) {
      this.errors.set(issueMessages(parsed.error.issues));
      return;
    }
    try {
      await this.api.saveLookupOption(this.editing()?.id ?? null, parsed.data);
      this.dialog().nativeElement.close();
      this.options.reload();
      this.toast.success('Opção salva.');
    } catch (error) {
      this.errors.set([problemMessage(error)]);
    }
  }
}

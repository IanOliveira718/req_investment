import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, resource, signal, viewChild } from '@angular/core';
import { form, FormField, readonly, validateStandardSchema } from '@angular/forms/signals';
import {
  AreaDto,
  upsertAreaRequestSchema,
  VALIDATION_KEYS,
  VALIDATION_LABELS,
  ValidationKey,
} from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { CheckboxGroup } from '../../../shared/components/checkbox-group';
import { applyContractLimits } from '../../../shared/forms/contract-limits';
import { FormFieldShell } from '../../../shared/forms/form-field';
import { issueMessages } from '../components/audit-entries';
import { SettingsApi } from '../data-access/settings.api';

interface AreaEditorModel {
  name: string;
  directorateId: string;
  validationKey: ValidationKey | '';
  memberLabels: string[];
  isActive: boolean;
}

/** Áreas e responsáveis. A Controladoria é obrigatória e não pode ser renomeada nem desativada. */
@Component({
  selector: 'app-areas-page',
  imports: [FormField, FormFieldShell, CheckboxGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="card__title">
        <div>
          <h2>Áreas e responsáveis</h2>
          <p class="field__hint">Qualquer responsável pode aprovar em nome da área. Vincule cada validação do formulário a uma área.</p>
        </div>
        @if (session.canAdminEdit()) {
          <button type="button" class="btn btn--primary" (click)="openEditor(null)">Nova área</button>
        }
      </div>
      @if (missingValidations().length) {
        <div class="alert alert--warning">
          Validações sem área configurada (aprovações com essas validações ficarão bloqueadas):
          <strong>{{ missingValidations().join(', ') }}</strong>
        </div>
      }
      <div class="table-wrapper">
        <table class="table table--stack">
          <caption class="visually-hidden">Áreas</caption>
          <thead>
            <tr>
              <th scope="col">Área</th>
              <th scope="col">Validação vinculada</th>
              <th scope="col">Responsáveis</th>
              <th scope="col">Situação</th>
              <th scope="col"><span class="visually-hidden">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            @for (area of areas.value() ?? []; track area.id) {
              <tr>
                <td data-label="Área"><strong>{{ area.name }}</strong>@if (area.isControladoria) { <span class="badge badge--PENDING_AREAS">Obrigatória</span> } @else if (area.isSystemArea) { <span class="badge badge--PENDING_AREAS">Perfil do portal</span> }</td>
                <td data-label="Validação">{{ area.validationKey ? validationLabels[area.validationKey] : '—' }}</td>
                <td data-label="Responsáveis">{{ memberNames(area) }}</td>
                <td data-label="Situação">{{ area.isActive ? 'Ativa' : 'Inativa' }}</td>
                <td data-label="Ações">
                  @if (session.canAdminEdit()) {
                    <button type="button" class="btn btn--link" (click)="openEditor(area)">Editar</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <dialog #editorDialog aria-labelledby="area-editor-title">
      <h2 id="area-editor-title">{{ editingArea() ? 'Editar área' : 'Nova área' }}</h2>
      @if (errors().length) {
        <div class="alert alert--error" role="alert"><ul>@for (message of errors(); track message) {<li>{{ message }}</li>}</ul></div>
      }
      <form class="stack" (submit)="save($event)" novalidate>
        <app-form-field label="Nome" required [hint]="isSystemArea() ? 'Área do sistema: o nome não pode ser alterado.' : ''">
          <input id="area-name" type="text" autocomplete="off" placeholder="Nome da área" [formField]="editorForm.name" />
        </app-form-field>
        <app-form-field label="Diretoria">
          <select id="area-directorate" [formField]="editorForm.directorateId">
            <option value="">Nenhuma</option>
            @for (directorate of directorates.value() ?? []; track directorate.id) {
              <option [value]="directorate.id">{{ directorate.name }}</option>
            }
          </select>
        </app-form-field>
        @if (!isSystemArea()) {
          <app-form-field label="Validação do formulário que esta área aprova">
            <select id="area-validation" [formField]="editorForm.validationKey">
              <option value="">Nenhuma</option>
              @for (key of validationKeys; track key) {
                <option [value]="key">{{ validationLabels[key] }}</option>
              }
            </select>
          </app-form-field>
        }
        <app-checkbox-group label="Responsáveis pela aprovação" [options]="userLabels()" [formField]="editorForm.memberLabels" />
        @if (!isSystemArea()) {
          <label class="checkbox"><input type="checkbox" [formField]="editorForm.isActive" /> Área ativa</label>
        }
        <div class="actions">
          <button type="button" class="btn btn--secondary" (click)="close()">Cancelar</button>
          <button type="submit" class="btn btn--primary" [disabled]="isSaving()">Salvar</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `.stack { display: flex; flex-direction: column; gap: 14px; } dialog { width: min(680px, calc(100vw - 32px)); }`,
})
export class AreasPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('editorDialog');

  protected readonly validationKeys = VALIDATION_KEYS;
  protected readonly validationLabels = VALIDATION_LABELS;
  protected readonly areas = resource({ loader: () => this.api.areas() });
  protected readonly directorates = resource({ loader: () => this.api.directorates() });
  protected readonly users = resource({ loader: () => this.api.userOptions() });

  protected readonly editingArea = signal<AreaDto | null>(null);
  protected readonly editor = signal<AreaEditorModel>({ name: '', directorateId: '', validationKey: '', memberLabels: [], isActive: true });
  protected readonly editorForm = form(this.editor, (path) => {
    // Áreas de sistema (Controladoria, Contábil, Fiscal, Financeiro): o nome não pode ser alterado.
    readonly(path.name, () => this.isSystemArea());
    validateStandardSchema(path.name, upsertAreaRequestSchema.shape.name);
    applyContractLimits(path, upsertAreaRequestSchema);
  });
  protected readonly errors = signal<string[]>([]);
  protected readonly isSaving = signal(false);

  protected readonly isSystemArea = computed(() => this.editingArea()?.isSystemArea ?? false);
  /** Rótulo "Nome <e-mail>" desambigua homônimos. */
  protected readonly userLabels = computed(() => (this.users.value() ?? []).map((user) => `${user.name} <${user.email}>`));
  protected readonly missingValidations = computed(() => {
    const configured = new Set((this.areas.value() ?? []).filter((area) => area.isActive).map((area) => area.validationKey));
    return VALIDATION_KEYS.filter((key) => !configured.has(key)).map((key) => VALIDATION_LABELS[key]);
  });

  protected memberNames(area: AreaDto): string {
    return area.members.map((member) => member.name).join(', ') || '—';
  }

  protected openEditor(area: AreaDto | null): void {
    this.editingArea.set(area);
    const users = this.users.value() ?? [];
    this.editor.set({
      name: area?.name ?? '',
      directorateId: area?.directorateId ?? '',
      validationKey: area?.validationKey ?? '',
      memberLabels: users
        .filter((user) => area?.members.some((member) => member.id === user.id))
        .map((user) => `${user.name} <${user.email}>`),
      isActive: area?.isActive ?? true,
    });
    this.editorForm().reset();
    this.errors.set([]);
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const model = this.editor();
    const memberIds = (this.users.value() ?? [])
      .filter((user) => model.memberLabels.includes(`${user.name} <${user.email}>`))
      .map((user) => user.id);
    const parsed = upsertAreaRequestSchema.safeParse({
      name: model.name,
      directorateId: model.directorateId || null,
      validationKey: model.validationKey || null,
      memberIds,
      isActive: model.isActive,
    });
    if (!parsed.success) {
      this.errors.set(issueMessages(parsed.error.issues));
      return;
    }
    this.isSaving.set(true);
    try {
      await this.api.saveArea(this.editingArea()?.id ?? null, parsed.data);
      this.toast.success('Área salva.');
      this.close();
      this.areas.reload();
      void this.session.reload();
    } catch (error) {
      this.errors.set([problemMessage(error)]);
    } finally {
      this.isSaving.set(false);
    }
  }
}

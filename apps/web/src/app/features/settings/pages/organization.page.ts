import { ChangeDetectionStrategy, Component, ElementRef, inject, resource, signal, viewChild } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import {
  CostCenterDto,
  DirectorateDto,
  upsertCostCenterRequestSchema,
  upsertDirectorateRequestSchema,
} from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { issueMessages } from '../components/audit-entries';
import { SettingsApi } from '../data-access/settings.api';

@Component({
  selector: 'app-organization-page',
  imports: [FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="form-grid">
      <section class="card col-6">
        <div class="card__title">
          <h2>Diretorias</h2>
          @if (session.canAdminEdit()) {
            <button type="button" class="btn btn--primary btn--small" (click)="openDirectorate(null)">Nova diretoria</button>
          }
        </div>
        <table class="table table--stack">
          <thead><tr><th scope="col">Nome</th><th scope="col">Situação</th><th scope="col"><span class="visually-hidden">Ações</span></th></tr></thead>
          <tbody>
            @for (directorate of directorates.value() ?? []; track directorate.id) {
              <tr>
                <td data-label="Nome">{{ directorate.name }}</td>
                <td data-label="Situação">{{ directorate.isActive ? 'Ativa' : 'Inativa' }}</td>
                <td data-label="Ações">
                  @if (session.canAdminEdit()) {
                    <button type="button" class="btn btn--link" (click)="openDirectorate(directorate)">Editar</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>

      <section class="card col-6">
        <div class="card__title">
          <h2>Centros de custo</h2>
          @if (session.canAdminEdit()) {
            <button type="button" class="btn btn--primary btn--small" (click)="openCostCenter(null)">Novo centro de custo</button>
          }
        </div>
        <table class="table table--stack">
          <thead><tr><th scope="col">Código</th><th scope="col">Nome</th><th scope="col">Área</th><th scope="col"><span class="visually-hidden">Ações</span></th></tr></thead>
          <tbody>
            @for (costCenter of costCenters.value() ?? []; track costCenter.id) {
              <tr [class.text-muted]="!costCenter.isActive">
                <td data-label="Código">{{ costCenter.code }}</td>
                <td data-label="Nome">{{ costCenter.name }}{{ costCenter.isActive ? '' : ' (inativo)' }}</td>
                <td data-label="Área">{{ areaName(costCenter.areaId) }}</td>
                <td data-label="Ações">
                  @if (session.canAdminEdit()) {
                    <button type="button" class="btn btn--link" (click)="openCostCenter(costCenter)">Editar</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    </div>

    <dialog #directorateDialog aria-labelledby="directorate-title">
      <h2 id="directorate-title">{{ editingDirectorate() ? 'Editar diretoria' : 'Nova diretoria' }}</h2>
      @if (errors().length) {
        <div class="alert alert--error" role="alert"><ul>@for (message of errors(); track message) {<li>{{ message }}</li>}</ul></div>
      }
      <form class="stack" (submit)="saveDirectorate($event)" novalidate>
        <div class="field">
          <label for="directorate-name">Nome<span class="required-mark" aria-hidden="true">*</span></label>
          <input id="directorate-name" type="text" [formField]="directorateForm.name" />
        </div>
        <label class="checkbox"><input type="checkbox" [formField]="directorateForm.isActive" /> Ativa</label>
        <div class="actions">
          <button type="button" class="btn btn--secondary" (click)="directorateDialog.close()">Cancelar</button>
          <button type="submit" class="btn btn--primary">Salvar</button>
        </div>
      </form>
    </dialog>

    <dialog #costCenterDialog aria-labelledby="cost-center-title">
      <h2 id="cost-center-title">{{ editingCostCenter() ? 'Editar centro de custo' : 'Novo centro de custo' }}</h2>
      @if (errors().length) {
        <div class="alert alert--error" role="alert"><ul>@for (message of errors(); track message) {<li>{{ message }}</li>}</ul></div>
      }
      <form class="stack" (submit)="saveCostCenter($event)" novalidate>
        <div class="field">
          <label for="cc-code">Código<span class="required-mark" aria-hidden="true">*</span></label>
          <input id="cc-code" type="text" [formField]="costCenterForm.code" />
        </div>
        <div class="field">
          <label for="cc-name">Nome<span class="required-mark" aria-hidden="true">*</span></label>
          <input id="cc-name" type="text" [formField]="costCenterForm.name" />
        </div>
        <div class="field">
          <label for="cc-area">Área responsável<span class="required-mark" aria-hidden="true">*</span></label>
          <select id="cc-area" [formField]="costCenterForm.areaId">
            <option value="">Selecione…</option>
            @for (area of areas.value() ?? []; track area.id) {
              <option [value]="area.id">{{ area.name }}</option>
            }
          </select>
        </div>
        <label class="checkbox"><input type="checkbox" [formField]="costCenterForm.isActive" /> Ativo</label>
        <div class="actions">
          <button type="button" class="btn btn--secondary" (click)="costCenterDialog.close()">Cancelar</button>
          <button type="submit" class="btn btn--primary">Salvar</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `.stack { display: flex; flex-direction: column; gap: 14px; }`,
})
export class OrganizationPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  protected readonly directorateDialog = viewChild.required<ElementRef<HTMLDialogElement>>('directorateDialog');
  protected readonly costCenterDialog = viewChild.required<ElementRef<HTMLDialogElement>>('costCenterDialog');

  protected readonly directorates = resource({ loader: () => this.api.directorates() });
  protected readonly costCenters = resource({ loader: () => this.api.costCenters() });
  protected readonly areas = resource({ loader: () => this.api.areas() });
  protected readonly errors = signal<string[]>([]);

  protected readonly editingDirectorate = signal<DirectorateDto | null>(null);
  protected readonly directorateModel = signal({ name: '', isActive: true });
  protected readonly directorateForm = form(this.directorateModel);

  protected readonly editingCostCenter = signal<CostCenterDto | null>(null);
  protected readonly costCenterModel = signal({ code: '', name: '', areaId: '', isActive: true });
  protected readonly costCenterForm = form(this.costCenterModel);

  protected areaName(areaId: string): string {
    return this.areas.value()?.find((area) => area.id === areaId)?.name ?? '—';
  }

  protected openDirectorate(directorate: DirectorateDto | null): void {
    this.editingDirectorate.set(directorate);
    this.directorateModel.set({ name: directorate?.name ?? '', isActive: directorate?.isActive ?? true });
    this.errors.set([]);
    this.directorateDialog().nativeElement.showModal();
  }

  protected openCostCenter(costCenter: CostCenterDto | null): void {
    this.editingCostCenter.set(costCenter);
    this.costCenterModel.set({
      code: costCenter?.code ?? '',
      name: costCenter?.name ?? '',
      areaId: costCenter?.areaId ?? '',
      isActive: costCenter?.isActive ?? true,
    });
    this.errors.set([]);
    this.costCenterDialog().nativeElement.showModal();
  }

  protected async saveDirectorate(event: Event): Promise<void> {
    event.preventDefault();
    const parsed = upsertDirectorateRequestSchema.safeParse(this.directorateModel());
    if (!parsed.success) {
      this.errors.set(issueMessages(parsed.error.issues));
      return;
    }
    await this.persist(async () => {
      await this.api.saveDirectorate(this.editingDirectorate()?.id ?? null, parsed.data);
      this.directorateDialog().nativeElement.close();
      this.directorates.reload();
    });
  }

  protected async saveCostCenter(event: Event): Promise<void> {
    event.preventDefault();
    const parsed = upsertCostCenterRequestSchema.safeParse(this.costCenterModel());
    if (!parsed.success) {
      this.errors.set(issueMessages(parsed.error.issues));
      return;
    }
    await this.persist(async () => {
      await this.api.saveCostCenter(this.editingCostCenter()?.id ?? null, parsed.data);
      this.costCenterDialog().nativeElement.close();
      this.costCenters.reload();
    });
  }

  private async persist(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      this.toast.success('Cadastro salvo.');
    } catch (error) {
      this.errors.set([problemMessage(error)]);
    }
  }
}

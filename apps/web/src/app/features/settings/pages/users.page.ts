import { ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, resource, signal, viewChild } from '@angular/core';
import { form, FormField, readonly, validateStandardSchema } from '@angular/forms/signals';
import {
  AdminRole,
  AuditLogDto,
  createUserRequestSchema,
  listUsersQuerySchema,
  updateUserRequestSchema,
  UserDto,
} from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { CheckboxGroup } from '../../../shared/components/checkbox-group';
import { applyContractLimits } from '../../../shared/forms/contract-limits';
import { FormFieldShell } from '../../../shared/forms/form-field';
import { DateTimeBrPipe } from '../../../shared/pipes';
import { AuditEntries, issueMessages } from '../components/audit-entries';
import { SettingsApi } from '../data-access/settings.api';

const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  NONE: 'Usuário',
  EDITOR: 'Admin (edição)',
  VIEWER: 'Admin (visualização)',
};

interface UserEditorModel {
  name: string;
  email: string;
  adminRole: AdminRole;
  /** datetime-local (horário local); vazio = acesso definitivo. */
  adminRoleExpiresAt: string;
  areaNames: string[];
  isActive: boolean;
}

function toLocalInput(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

@Component({
  selector: 'app-users-page',
  imports: [FormField, FormFieldShell, CheckboxGroup, AuditEntries, DateTimeBrPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users.page.html',
  styles: `
    .toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; justify-content: space-between; margin-bottom: 16px; }
    .toolbar form { display: flex; gap: 8px; flex: 1 1 320px; }
    .stack { display: flex; flex-direction: column; gap: 14px; }
    dialog { width: min(640px, calc(100vw - 32px)); }
    .history { max-height: 60vh; overflow: auto; }
    .load-more { justify-content: center; margin-top: 16px; }
  `,
})
export class UsersPage implements OnInit {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  private readonly editorDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editorDialog');
  private readonly historyDialog = viewChild.required<ElementRef<HTMLDialogElement>>('historyDialog');

  protected readonly roleLabels = ADMIN_ROLE_LABELS;
  protected readonly roles: AdminRole[] = ['NONE', 'EDITOR', 'VIEWER'];
  protected readonly areas = resource({ loader: () => this.api.areas() });
  protected readonly searchModel = signal({ search: '' });
  protected readonly searchForm = form(this.searchModel, (path) => applyContractLimits(path, listUsersQuerySchema));
  protected readonly users = signal<UserDto[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly isLoading = signal(false);

  protected readonly editingUser = signal<UserDto | null>(null);
  protected readonly editor = signal<UserEditorModel>(this.emptyEditor());
  protected readonly editorForm = form(this.editor, (path) => {
    // E-mail é a identidade de login: não é alterado após a criação.
    readonly(path.email, () => this.editingUser() !== null);
    // Erros por campo enquanto o usuário preenche; o salvamento continua validando o payload inteiro.
    validateStandardSchema(path.name, createUserRequestSchema.shape.name);
    validateStandardSchema(path.email, createUserRequestSchema.shape.email);
    applyContractLimits(path, createUserRequestSchema);
  });
  protected readonly editorErrors = signal<string[]>([]);
  protected readonly isSaving = signal(false);

  protected readonly historyUser = signal<UserDto | null>(null);
  protected readonly history = signal<AuditLogDto[]>([]);

  ngOnInit(): void {
    void this.load(true);
  }

  protected areaList(user: UserDto): string {
    return user.areas.map((area) => area.name).join(', ') || '—';
  }

  protected areaNames(): string[] {
    return (this.areas.value() ?? []).map((area) => area.name);
  }

  protected async search(event: Event): Promise<void> {
    event.preventDefault();
    await this.load(true);
  }

  protected async load(reset: boolean): Promise<void> {
    this.isLoading.set(true);
    try {
      const page = await this.api.listUsers(this.searchModel().search, reset ? null : this.nextCursor());
      this.users.set(reset ? page.data : [...this.users(), ...page.data]);
      this.nextCursor.set(page.meta.nextCursor);
    } catch (error) {
      this.toast.error(problemMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected openCreate(): void {
    this.editingUser.set(null);
    this.editor.set(this.emptyEditor());
    this.editorForm().reset();
    this.editorErrors.set([]);
    this.editorDialog().nativeElement.showModal();
  }

  protected openEdit(user: UserDto): void {
    this.editingUser.set(user);
    this.editor.set({
      name: user.name,
      email: user.email,
      adminRole: user.adminRole,
      adminRoleExpiresAt: toLocalInput(user.adminRoleExpiresAt),
      areaNames: user.areas.map((area) => area.name),
      isActive: user.isActive,
    });
    this.editorForm().reset();
    this.editorErrors.set([]);
    this.editorDialog().nativeElement.showModal();
  }

  protected closeEditor(): void {
    this.editorDialog().nativeElement.close();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const model = this.editor();
    const areaIds = (this.areas.value() ?? []).filter((area) => model.areaNames.includes(area.name)).map((area) => area.id);
    const base = {
      name: model.name,
      adminRole: model.adminRole,
      adminRoleExpiresAt:
        model.adminRole === 'VIEWER' && model.adminRoleExpiresAt ? new Date(model.adminRoleExpiresAt).toISOString() : null,
      areaIds,
    };
    const editing = this.editingUser();
    const parsed = editing
      ? updateUserRequestSchema.safeParse({ ...base, isActive: model.isActive })
      : createUserRequestSchema.safeParse({ ...base, email: model.email });
    if (!parsed.success) {
      this.editorErrors.set(issueMessages(parsed.error.issues));
      return;
    }
    this.isSaving.set(true);
    try {
      if (editing) {
        await this.api.updateUser(editing.id, updateUserRequestSchema.parse({ ...base, isActive: model.isActive }));
        this.toast.success('Usuário atualizado.');
      } else {
        await this.api.createUser(createUserRequestSchema.parse({ ...base, email: model.email }));
        this.toast.success('Usuário criado. O convite foi enviado por e-mail.');
      }
      this.closeEditor();
      await this.load(true);
    } catch (error) {
      this.editorErrors.set([problemMessage(error)]);
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async resendInvite(user: UserDto): Promise<void> {
    try {
      await this.api.resendInvite(user.id);
      this.toast.success(`Link de acesso reenviado para ${user.name}.`);
    } catch (error) {
      this.toast.error(problemMessage(error));
    }
  }

  protected async openHistory(user: UserDto): Promise<void> {
    this.historyUser.set(user);
    this.history.set([]);
    this.historyDialog().nativeElement.showModal();
    try {
      const page = await this.api.auditLogs({ entityType: 'USER', entityId: user.id, cursor: null });
      this.history.set(page.data);
    } catch (error) {
      this.toast.error(problemMessage(error));
    }
  }

  protected closeHistory(): void {
    this.historyDialog().nativeElement.close();
  }

  private emptyEditor(): UserEditorModel {
    return { name: '', email: '', adminRole: 'NONE', adminRoleExpiresAt: '', areaNames: [], isActive: true };
  }
}

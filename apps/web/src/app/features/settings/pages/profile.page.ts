import { ChangeDetectionStrategy, Component, inject, linkedSignal, signal } from '@angular/core';
import { form, FormField, submit, validate, validateStandardSchema } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { changePasswordRequestSchema, updateProfileRequestSchema } from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { FieldError } from '../../../shared/components/field-error';
import { SettingsApi } from '../data-access/settings.api';

@Component({
  selector: 'app-profile-page',
  imports: [FormField, FieldError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let me = session.me();
    <div class="form-grid">
      <section class="card col-6" aria-labelledby="profile-title">
        <h2 id="profile-title">Dados pessoais</h2>
        <form (submit)="saveProfile($event)" novalidate class="stack">
          <div class="field">
            <label for="profile-name">Nome</label>
            <input id="profile-name" type="text" autocomplete="name" [formField]="profileForm.name" aria-describedby="profile-name-error" />
            <app-field-error [errors]="profileForm.name().errors()" [show]="profileForm.name().touched()" errorId="profile-name-error" />
          </div>
          <div class="field">
            <label for="profile-email">E-mail</label>
            <input id="profile-email" type="email" [value]="me?.email ?? ''" readonly />
            <span class="field__hint">Para alterar o e-mail, fale com um administrador.</span>
          </div>
          <div class="field">
            <span class="field__label">Minhas áreas (responsável por aprovações)</span>
            <span>{{ myAreas() }}</span>
          </div>
          <div class="actions"><button type="submit" class="btn btn--primary">Salvar</button></div>
        </form>
      </section>

      <section class="card col-6" aria-labelledby="password-title">
        <h2 id="password-title">Alterar senha</h2>
        @if (passwordError()) {
          <div class="alert alert--error" role="alert">{{ passwordError() }}</div>
        }
        <form (submit)="changePassword($event)" novalidate class="stack">
          <div class="field">
            <label for="current-password">Senha atual</label>
            <input id="current-password" type="password" autocomplete="current-password" [formField]="passwordForm.currentPassword" aria-describedby="current-password-error" />
            <app-field-error [errors]="passwordForm.currentPassword().errors()" [show]="passwordForm.currentPassword().touched()" errorId="current-password-error" />
          </div>
          <div class="field">
            <label for="new-password">Nova senha</label>
            <input id="new-password" type="password" autocomplete="new-password" [formField]="passwordForm.newPassword" aria-describedby="new-password-error" />
            <app-field-error [errors]="passwordForm.newPassword().errors()" [show]="passwordForm.newPassword().touched()" errorId="new-password-error" />
          </div>
          <div class="field">
            <label for="confirm-password">Confirme a nova senha</label>
            <input id="confirm-password" type="password" autocomplete="new-password" [formField]="passwordForm.confirmation" aria-describedby="confirm-password-error" />
            <app-field-error [errors]="passwordForm.confirmation().errors()" [show]="passwordForm.confirmation().touched()" errorId="confirm-password-error" />
          </div>
          <div class="actions"><button type="submit" class="btn btn--primary">Alterar senha</button></div>
        </form>
        <hr />
        <p class="field__hint">Encerra a sessão em todos os navegadores e dispositivos.</p>
        <button type="button" class="btn btn--secondary" (click)="logoutAll()">Sair de todos os dispositivos</button>
      </section>
    </div>
  `,
  styles: `.stack { display: flex; flex-direction: column; gap: 16px; } hr { border: 0; border-top: 1px solid var(--color-border); margin: 20px 0; }`,
})
export class ProfilePage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly profile = linkedSignal(() => ({ name: this.session.me()?.name ?? '' }));
  protected readonly profileForm = form(this.profile, (path) => validateStandardSchema(path, updateProfileRequestSchema));
  protected readonly passwords = signal({ currentPassword: '', newPassword: '', confirmation: '' });
  protected readonly passwordForm = form(this.passwords, (path) => {
    validateStandardSchema(path.currentPassword, changePasswordRequestSchema.shape.currentPassword);
    validateStandardSchema(path.newPassword, changePasswordRequestSchema.shape.newPassword);
    validate(path.confirmation, ({ value, valueOf }) =>
      value() === valueOf(path.newPassword) ? undefined : { kind: 'mismatch', message: 'As senhas não conferem' },
    );
  });
  protected readonly passwordError = signal<string | null>(null);

  protected myAreas(): string {
    const areas = this.session.me()?.areas ?? [];
    return areas.length ? areas.map((area) => area.name).join(', ') : 'Nenhuma';
  }

  protected async saveProfile(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.profileForm, async () => {
      try {
        await this.api.updateProfile(this.profile().name);
        await this.session.reload();
        this.toast.success('Perfil atualizado.');
      } catch (error) {
        this.toast.error(problemMessage(error));
      }
      return undefined;
    });
  }

  protected async changePassword(event: Event): Promise<void> {
    event.preventDefault();
    this.passwordError.set(null);
    await submit(this.passwordForm, async () => {
      try {
        const { currentPassword, newPassword } = this.passwords();
        await this.api.changePassword({ currentPassword, newPassword });
        this.passwords.set({ currentPassword: '', newPassword: '', confirmation: '' });
        this.passwordForm().reset();
        this.toast.success('Senha alterada. As outras sessões foram encerradas.');
      } catch (error) {
        this.passwordError.set(problemMessage(error));
      }
      return undefined;
    });
  }

  protected async logoutAll(): Promise<void> {
    await this.session.logout(true);
    await this.router.navigate(['/login']);
  }
}

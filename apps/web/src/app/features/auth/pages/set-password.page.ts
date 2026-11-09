import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { form, FormField, submit, validate, validateStandardSchema } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { newPasswordSchema, PASSWORD_MIN_LENGTH } from '@reqinv/contracts';
import { firstValueFrom } from 'rxjs';
import { problemMessage } from '../../../core/http/problem';
import { ToastService } from '../../../core/toast.service';
import { FieldError } from '../../../shared/components/field-error';
import { TurnstileWidget } from '../../../shared/components/turnstile-widget';

/** Definição de senha via link de convite ou recuperação. O token chega no fragmento (#token=…). */
@Component({
  selector: 'app-set-password-page',
  imports: [FormField, RouterLink, FieldError, TurnstileWidget],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="auth-card">
      <h1>Definir senha</h1>
      @if (!token()) {
        <div class="alert alert--error" role="alert">Link inválido. Solicite um novo link de acesso.</div>
        <p class="links"><a routerLink="/esqueci-senha">Solicitar novo link</a></p>
      } @else {
        <p class="lead">Crie uma senha com ao menos {{ minLength }} caracteres.</p>
        @if (errorMessage()) {
          <div class="alert alert--error" role="alert">{{ errorMessage() }}</div>
        }
        <form (submit)="onSubmit($event)" novalidate>
          <div class="field">
            <label for="password">Nova senha</label>
            <input id="password" type="password" autocomplete="new-password" [formField]="passwordForm.password" aria-describedby="password-error" />
            <app-field-error [errors]="passwordForm.password().errors()" [show]="passwordForm.password().touched()" errorId="password-error" />
          </div>
          <div class="field">
            <label for="confirmation">Confirme a senha</label>
            <input id="confirmation" type="password" autocomplete="new-password" [formField]="passwordForm.confirmation" aria-describedby="confirmation-error" />
            <app-field-error [errors]="passwordForm.confirmation().errors()" [show]="passwordForm.confirmation().touched()" errorId="confirmation-error" />
          </div>
          <app-turnstile action="reset-password" (token)="turnstileToken.set($event)" />
          <button type="submit" class="btn btn--primary" [disabled]="isSubmitting()">Salvar senha</button>
        </form>
      }
    </main>
  `,
  styleUrl: './auth-layout.scss',
})
export class SetPasswordPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly toast = inject(ToastService);
  private readonly turnstile = viewChild(TurnstileWidget);
  protected readonly minLength = PASSWORD_MIN_LENGTH;
  protected readonly token = signal<string | null>(null);
  protected readonly model = signal({ password: '', confirmation: '' });
  protected readonly passwordForm = form(this.model, (path) => {
    validateStandardSchema(path.password, newPasswordSchema);
    validate(path.confirmation, ({ value, valueOf }) =>
      value() === valueOf(path.password) ? undefined : { kind: 'mismatch', message: 'As senhas não conferem' },
    );
  });
  protected readonly turnstileToken = signal<string | undefined>(undefined);
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    this.token.set(fragment.get('token'));
    // Remove o token da barra de endereço/histórico (via Location para manter o roteador em sincronia).
    this.location.replaceState('/definir-senha');
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.passwordForm, async () => {
      this.isSubmitting.set(true);
      this.errorMessage.set(null);
      try {
        await firstValueFrom(
          this.http.post('/api/v1/auth/reset-password', {
            token: this.token(),
            password: this.model().password,
            turnstileToken: this.turnstileToken(),
          }),
        );
        this.toast.success('Senha definida. Entre com sua nova senha.');
        await this.router.navigate(['/login']);
      } catch (error) {
        this.errorMessage.set(problemMessage(error));
        this.turnstile()?.reset();
      } finally {
        this.isSubmitting.set(false);
      }
      return undefined;
    });
  }
}

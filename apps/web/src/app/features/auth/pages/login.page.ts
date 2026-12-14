import { ChangeDetectionStrategy, Component, inject, input, signal, viewChild } from '@angular/core';
import { form, FormField, submit, validateStandardSchema } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { loginRequestSchema } from '@reqinv/contracts';
import { SessionStore } from '../../../core/auth/session.store';
import { problemMessage } from '../../../core/http/problem';
import { FieldError } from '../../../shared/components/field-error';
import { TurnstileWidget } from '../../../shared/components/turnstile-widget';

@Component({
  selector: 'app-login-page',
  imports: [FormField, RouterLink, FieldError, TurnstileWidget],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="auth-card">
      <h1>Portal de Controladoria e Financeiro</h1>
      <p class="lead">Entre com seu e-mail corporativo.</p>
      @if (errorMessage()) {
        <div class="alert alert--error" role="alert">{{ errorMessage() }}</div>
      }
      <form (submit)="onSubmit($event)" novalidate>
        <div class="field">
          <label for="email">E-mail</label>
          <input
            id="email"
            type="email"
            autocomplete="username"
            [formField]="loginForm.email"
            [attr.aria-invalid]="loginForm.email().touched() && loginForm.email().invalid()"
            aria-describedby="email-error"
          />
          <app-field-error [errors]="loginForm.email().errors()" [show]="loginForm.email().touched()" errorId="email-error" />
        </div>
        <div class="field">
          <label for="password">Senha</label>
          <input
            id="password"
            type="password"
            autocomplete="current-password"
            [formField]="loginForm.password"
            [attr.aria-invalid]="loginForm.password().touched() && loginForm.password().invalid()"
            aria-describedby="password-error"
          />
          <app-field-error [errors]="loginForm.password().errors()" [show]="loginForm.password().touched()" errorId="password-error" />
        </div>
        <app-turnstile action="login" (token)="turnstileToken.set($event)" />
        <button type="submit" class="btn btn--primary" [disabled]="isSubmitting()">
          {{ isSubmitting() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
      <p class="links"><a routerLink="/esqueci-senha">Esqueci minha senha</a></p>
    </main>
  `,
  styleUrl: './auth-layout.scss',
})
export class LoginPage {
  readonly returnUrl = input<string>();
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly turnstile = viewChild.required(TurnstileWidget);

  protected readonly model = signal({ email: '', password: '' });
  protected readonly loginForm = form(this.model, (path) => validateStandardSchema(path, loginRequestSchema));
  protected readonly turnstileToken = signal<string | undefined>(undefined);
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMessage.set(null);
    await submit(this.loginForm, async () => {
      this.isSubmitting.set(true);
      try {
        await this.session.login({ ...this.model(), turnstileToken: this.turnstileToken() });
        // Só aceita caminhos internos (evita open redirect).
        const target = this.returnUrl()?.startsWith('/') && !this.returnUrl()?.startsWith('//') ? this.returnUrl() : '/';
        await this.router.navigateByUrl(target ?? '/');
      } catch (error) {
        this.errorMessage.set(problemMessage(error));
        this.turnstile().reset();
      } finally {
        this.isSubmitting.set(false);
      }
      return undefined;
    });
  }
}

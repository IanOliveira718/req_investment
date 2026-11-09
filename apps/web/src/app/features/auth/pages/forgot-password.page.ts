import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { form, FormField, submit, validateStandardSchema } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { forgotPasswordRequestSchema } from '@reqinv/contracts';
import { firstValueFrom } from 'rxjs';
import { problemMessage } from '../../../core/http/problem';
import { FieldError } from '../../../shared/components/field-error';
import { TurnstileWidget } from '../../../shared/components/turnstile-widget';

@Component({
  selector: 'app-forgot-password-page',
  imports: [FormField, RouterLink, FieldError, TurnstileWidget],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="auth-card">
      <h1>Recuperar senha</h1>
      @if (sentMessage()) {
        <div class="alert alert--success" role="status">{{ sentMessage() }}</div>
        <p class="links"><a routerLink="/login">Voltar ao login</a></p>
      } @else {
        <p class="lead">Informe seu e-mail para receber o link de redefinição.</p>
        @if (errorMessage()) {
          <div class="alert alert--error" role="alert">{{ errorMessage() }}</div>
        }
        <form (submit)="onSubmit($event)" novalidate>
          <div class="field">
            <label for="email">E-mail</label>
            <input id="email" type="email" autocomplete="email" [formField]="resetForm.email" aria-describedby="email-error" />
            <app-field-error [errors]="resetForm.email().errors()" [show]="resetForm.email().touched()" errorId="email-error" />
          </div>
          <app-turnstile action="forgot-password" (token)="turnstileToken.set($event)" />
          <button type="submit" class="btn btn--primary" [disabled]="isSubmitting()">Enviar link</button>
        </form>
        <p class="links"><a routerLink="/login">Voltar ao login</a></p>
      }
    </main>
  `,
  styleUrl: './auth-layout.scss',
})
export class ForgotPasswordPage {
  private readonly http = inject(HttpClient);
  private readonly turnstile = viewChild(TurnstileWidget);
  protected readonly model = signal({ email: '' });
  protected readonly resetForm = form(this.model, (path) => validateStandardSchema(path, forgotPasswordRequestSchema));
  protected readonly turnstileToken = signal<string | undefined>(undefined);
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly sentMessage = signal<string | null>(null);

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.resetForm, async () => {
      this.isSubmitting.set(true);
      this.errorMessage.set(null);
      try {
        const response = await firstValueFrom(
          this.http.post<{ message: string }>('/api/v1/auth/forgot-password', {
            ...this.model(),
            turnstileToken: this.turnstileToken(),
          }),
        );
        this.sentMessage.set(response.message);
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

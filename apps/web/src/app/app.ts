import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './core/toast.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet />
    <div class="toasts" role="status" aria-live="polite">
      @for (toast of toastService.toasts(); track toast.id) {
        <div class="toast" [class]="'toast toast--' + toast.kind">
          <span>{{ toast.message }}</span>
          <button type="button" class="btn btn--link" (click)="toastService.dismiss(toast.id)" aria-label="Fechar mensagem">✕</button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts { position: fixed; right: 16px; bottom: 16px; display: flex; flex-direction: column; gap: 8px; z-index: 1000; max-width: min(420px, calc(100vw - 32px)); }
    .toast { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; padding: 12px 14px; border-radius: 8px; box-shadow: 0 6px 16px rgba(0,0,0,.15); background: #fff; border-left: 4px solid var(--color-primary); }
    .toast--success { border-left-color: var(--color-success); }
    .toast--error { border-left-color: var(--color-danger); }
  `,
})
export class App {
  protected readonly toastService = inject(ToastService);
}

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  OnInit,
  output,
  viewChild,
} from '@angular/core';
import { SessionStore } from '../../core/auth/session.store';

const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(widgetId: string): void;
  reset(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Turnstile script failed to load'));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Widget Cloudflare Turnstile. Quando desligado no backend (TURNSTILE_ENABLED=false, mock),
 * não renderiza nada e emite `ready` com token vazio — o guard do backend aprova.
 */
@Component({
  selector: 'app-turnstile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #container></div>`,
})
export class TurnstileWidget implements OnInit {
  readonly action = input.required<string>();
  readonly token = output<string | undefined>();
  private readonly container = viewChild.required<ElementRef<HTMLDivElement>>('container');
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private widgetId: string | null = null;

  async ngOnInit(): Promise<void> {
    const config = await this.session.publicConfig();
    if (!config.turnstile.enabled || !config.turnstile.siteKey) {
      this.token.emit(undefined);
      return;
    }
    await loadScript();
    if (!window.turnstile) {
      return;
    }
    this.widgetId = window.turnstile.render(this.container().nativeElement, {
      sitekey: config.turnstile.siteKey,
      action: this.action(),
      language: 'pt-br',
      callback: (value: string) => this.token.emit(value),
      'expired-callback': () => this.token.emit(undefined),
    });
    this.destroyRef.onDestroy(() => {
      if (this.widgetId) {
        window.turnstile?.remove(this.widgetId);
      }
    });
  }

  /** Token é de uso único: reseta após cada tentativa. */
  reset(): void {
    if (this.widgetId) {
      window.turnstile?.reset(this.widgetId);
    }
  }
}

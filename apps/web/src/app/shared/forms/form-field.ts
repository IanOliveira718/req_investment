import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { MIN_CHARACTERS } from './contract-limits';
import { hasContent, shouldShowError } from './field-feedback';

/** Pausa na digitação a partir da qual erros de formato aparecem. */
const TYPING_PAUSE_MS = 600;
/** O contador aparece ao focar textos longos ou ao se aproximar do limite. */
const LONG_TEXT_THRESHOLD = 100;
const NEAR_LIMIT_RATIO = 0.8;
const NATIVE_CONTROLS = 'input, select, textarea';
const FREE_TEXT_TYPES = new Set(['text', 'search']);

let nextFieldId = 0;

/**
 * Moldura padrão de um campo de formulário: rótulo (com marca de obrigatório), dica,
 * mensagem de erro e contador de caracteres. Encontra o controle projetado pelo `[formField]`
 * e liga nele `aria-invalid`, `aria-describedby` e `aria-required`, para que todos os formulários
 * tenham o mesmo comportamento sem repetir essa marcação.
 *
 * Uso: `<app-form-field label="Nome" required hint="..."><input id="nome" [formField]="f.nome" /></app-form-field>`
 */
@Component({
  selector: 'app-form-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'field',
    '[class.field--invalid]': 'showError()',
    '[class.field--valid]': 'showValid()',
    '[class.field--disabled]': 'isDisabled()',
    '[class.field--readonly]': 'isReadonly()',
    '(focusin)': 'hasFocus.set(true)',
    '(focusout)': 'hasFocus.set(false)',
    '(input)': 'onTyping()',
  },
  template: `
    <label [attr.for]="controlId() || null" [class.visually-hidden]="hideLabel()">
      {{ label() }}@if (required()) {<span class="required-mark" aria-hidden="true">*</span>}
    </label>
    <ng-content />
    @if (hint()) {
      <span class="field__hint" [class.field__hint--alert]="hintAlert()" [id]="hintId()">{{ hint() }}</span>
    }
    @if (showError() || counter() || minimumNotice()) {
      <div class="field__feedback">
        @if (showError()) {
          <p class="field-error" [id]="errorId()">{{ errorMessage() }}</p>
        } @else if (minimumNotice(); as notice) {
          <span class="field__hint" [id]="minimumId()">{{ notice }}</span>
        }
        @if (counter(); as text) {
          <span class="field__counter" [class.field__counter--limit]="isAtLimit()" aria-hidden="true">{{ text }}</span>
        }
      </div>
    }
  `,
})
export class FormFieldShell {
  readonly label = input.required<string>();
  readonly hint = input('');
  /** Destaca a dica como alerta (ex.: gasto atual acima do orçado). */
  readonly hintAlert = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  /** Rótulo só para leitores de tela (ex.: células da grade de despesas). */
  readonly hideLabel = input(false, { transform: booleanAttribute });
  /** Destaca em verde quando o valor digitado está válido (campos com formato, como CNPJ/CPF). */
  readonly confirmValid = input(false, { transform: booleanAttribute });

  private readonly formField = contentChild(FormField);
  protected readonly hasFocus = signal(false);
  private readonly isTyping = signal(false);
  private typingTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly controlId = signal('');
  private readonly fallbackId = `app-field-${nextFieldId++}`;

  private readonly state = computed(() => this.formField()?.state());
  protected readonly hintId = computed(() => `${this.controlId()}-hint`);
  protected readonly errorId = computed(() => `${this.controlId()}-error`);
  protected readonly minimumId = computed(() => `${this.controlId()}-minimum`);

  protected readonly showError = computed(() => {
    const state = this.state();
    return !!state && shouldShowError(state, this.isTyping());
  });
  protected readonly showValid = computed(() => {
    const state = this.state();
    return this.confirmValid() && !!state && state.valid() && state.dirty() && hasContent(state.value());
  });
  protected readonly isDisabled = computed(() => this.state()?.disabled() ?? false);
  protected readonly isReadonly = computed(() => this.state()?.readonly() ?? false);
  protected readonly errorMessage = computed(() => {
    const errors = this.state()?.errors() ?? [];
    return errors.find((error) => error.message)?.message ?? 'Campo inválido';
  });

  private readonly textLength = computed(() => {
    const value = this.state()?.value();
    return typeof value === 'string' ? value.length : null;
  });
  private readonly maxLength = computed(() => this.state()?.maxLength?.());
  private readonly minLength = computed(() => this.state()?.metadata(MIN_CHARACTERS)?.());
  /** O contador só faz sentido em texto livre digitado direto no campo nativo (não em máscaras, e-mail ou senha). */
  private readonly isFreeText = computed(() => {
    const element = this.formField()?.element;
    return element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && FREE_TEXT_TYPES.has(element.type));
  });
  protected readonly isAtLimit = computed(() => {
    const length = this.textLength();
    const max = this.maxLength();
    return length !== null && max !== undefined && length >= max;
  });
  protected readonly counter = computed(() => {
    const length = this.textLength();
    const max = this.maxLength();
    if (length === null || max === undefined || !this.isFreeText() || this.isDisabled() || this.isReadonly()) {
      return '';
    }
    const isRelevant = (max >= LONG_TEXT_THRESHOLD && this.hasFocus()) || length >= max * NEAR_LIMIT_RATIO;
    return isRelevant ? `${length}/${max}` : '';
  });
  protected readonly minimumNotice = computed(() => {
    const length = this.textLength();
    const min = this.minLength();
    if (length === null || min === undefined || length >= min || this.isReadonly() || (length === 0 && !this.hasFocus())) {
      return '';
    }
    const missing = min - length;
    return `Mínimo de ${min} caracteres — falta${missing > 1 ? 'm' : ''} ${missing}.`;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.typingTimer));

    // Liga rótulo, dica e erro ao controle real (o próprio input ou o input interno de um controle customizado).
    afterRenderEffect(() => {
      const control = this.controlElement();
      if (!control) {
        return;
      }
      if (!control.id) {
        control.id = this.fallbackId;
      }
      this.controlId.set(control.id);
      const describedBy = [
        this.hint() ? this.hintId() : '',
        this.showError() ? this.errorId() : '',
        !this.showError() && this.minimumNotice() ? this.minimumId() : '',
      ].filter(Boolean);
      setAttribute(control, 'aria-describedby', describedBy.join(' ') || null);
      setAttribute(control, 'aria-invalid', this.showError() ? 'true' : null);
      setAttribute(control, 'aria-required', this.required() ? 'true' : null);
    });
  }

  protected onTyping(): void {
    this.isTyping.set(true);
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => this.isTyping.set(false), TYPING_PAUSE_MS);
  }

  private controlElement(): HTMLElement | null {
    const host = this.formField()?.element;
    if (!host) {
      return null;
    }
    return host.matches(NATIVE_CONTROLS) ? host : (host.querySelector<HTMLElement>(NATIVE_CONTROLS) ?? host);
  }
}

function setAttribute(element: HTMLElement, name: string, value: string | null): void {
  if (value === null) {
    element.removeAttribute(name);
  } else if (element.getAttribute(name) !== value) {
    element.setAttribute(name, value);
  }
}

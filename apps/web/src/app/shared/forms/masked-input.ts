import { ChangeDetectionStrategy, Component, computed, ElementRef, input, model, output, viewChild } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { caretPositionFor, type InputMask } from './masks';

/**
 * Campo texto com máscara (CNPJ/CPF, chave de acesso, só dígitos). Exibe o valor formatado,
 * mas grava no formulário o valor sem máscara — o mesmo formato que o backend já recebe.
 * Rótulo, erro e atributos ARIA ficam a cargo do `app-form-field` que o envolve.
 */
@Component({
  selector: 'app-masked-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <input
      #control
      type="text"
      autocomplete="off"
      spellcheck="false"
      [id]="inputId()"
      [attr.inputmode]="mask().inputMode"
      [attr.placeholder]="placeholder() || null"
      [value]="display()"
      [disabled]="disabled()"
      [readOnly]="readonly()"
      (input)="onInput($event)"
      (blur)="touch.emit()"
    />
  `,
  host: { class: 'masked-input' },
})
export class MaskedInput implements FormValueControl<string> {
  readonly value = model<string>('');
  readonly mask = input.required<InputMask>();
  readonly inputId = input.required<string>();
  readonly placeholder = input('');
  readonly disabled = input(false);
  readonly readonly = input(false);
  /** Limite do contrato (preenchido pelo Signal Forms a partir do `maxLength` do schema). */
  readonly maxLength = input<number | undefined>(undefined);
  /** Limite próprio do campo, quando o contrato valida por padrão em vez de tamanho (ex.: 4 dígitos). */
  readonly maxCharacters = input<number | undefined>(undefined);
  readonly touch = output<void>();

  private readonly control = viewChild.required<ElementRef<HTMLInputElement>>('control');
  private readonly rawLimit = computed(() => {
    const limits = [this.maxLength(), this.maxCharacters()].filter((limit): limit is number => limit !== undefined);
    return limits.length > 0 ? Math.min(...limits) : undefined;
  });
  protected readonly display = computed(() => {
    const mask = this.mask();
    return mask.format(mask.normalize(this.value() ?? '', this.rawLimit()));
  });

  /** Usado pelo Signal Forms para levar o foco ao campo (ex.: resumo de erros). */
  focus(options?: FocusOptions): void {
    this.control().nativeElement.focus(options);
  }

  protected onInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    const mask = this.mask();
    const caret = element.selectionStart ?? element.value.length;
    const significantBeforeCaret = [...element.value.slice(0, caret)].filter((character) => mask.isSignificant(character)).length;
    const raw = mask.normalize(element.value, this.rawLimit());
    this.value.set(raw);
    // Reescreve o texto mesmo quando o valor não muda (ex.: letra digitada num campo numérico).
    const formatted = mask.format(raw);
    element.value = formatted;
    const position = caretPositionFor(formatted, Math.min(significantBeforeCaret, raw.length), mask);
    element.setSelectionRange(position, position);
  }
}

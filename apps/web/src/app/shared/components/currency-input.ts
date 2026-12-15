import { ChangeDetectionStrategy, Component, computed, ElementRef, input, model, output, viewChild } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { Money } from '@reqinv/br-utils';

const MAX_DIGITS = 15;

/**
 * Campo monetário em reais. Exibe "R$ 1.234,56"; o valor do formulário é a string decimal
 * do contrato ("1234.56"), sem ponto flutuante. A digitação preenche da direita (centavos).
 * Rótulo, erro e atributos ARIA ficam a cargo do `app-form-field` que o envolve.
 */
@Component({
  selector: 'app-currency-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="currency">
      <span class="currency__prefix" aria-hidden="true">R$</span>
      <input
        #control
        type="text"
        inputmode="numeric"
        autocomplete="off"
        placeholder="0,00"
        [id]="inputId()"
        [value]="display()"
        [disabled]="disabled()"
        [readOnly]="readonly()"
        (input)="onInput($event)"
        (blur)="touch.emit()"
      />
    </div>
  `,
})
export class CurrencyInput implements FormValueControl<string> {
  readonly value = model<string>('');
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly inputId = input.required<string>();
  readonly touch = output<void>();

  private readonly control = viewChild.required<ElementRef<HTMLInputElement>>('control');

  protected readonly display = computed(() => {
    const current = this.value();
    if (!current || !Money.isValidDecimalString(current)) {
      return '';
    }
    return Money.fromDecimalString(current).formatBrl().replace('R$ ', '');
  });

  /** Usado pelo Signal Forms para levar o foco ao campo (ex.: resumo de erros). */
  focus(options?: FocusOptions): void {
    this.control().nativeElement.focus(options);
  }

  protected onInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    const digits = element.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
    const next = digits ? Money.fromCents(BigInt(digits)).toDecimalString() : '';
    this.value.set(next);
    // Mantém o texto formatado mesmo quando o valor do modelo não muda.
    element.value = this.display();
  }
}

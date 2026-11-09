import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { Money } from '@reqinv/br-utils';

const MAX_DIGITS = 15;

/**
 * Campo monetário em reais. Exibe "R$ 1.234,56"; o valor do formulário é a string decimal
 * do contrato ("1234.56"), sem ponto flutuante. A digitação preenche da direita (centavos).
 */
@Component({
  selector: 'app-currency-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="currency" [class.is-invalid]="invalid() && touched()">
      <span class="currency__prefix" aria-hidden="true">R$</span>
      <input
        type="text"
        inputmode="numeric"
        autocomplete="off"
        [id]="inputId()"
        [value]="display()"
        [disabled]="disabled()"
        [attr.aria-invalid]="invalid() && touched()"
        [attr.aria-describedby]="describedBy() || null"
        [attr.aria-required]="required()"
        (input)="onInput($event)"
        (blur)="touch.emit()"
      />
    </div>
  `,
  styles: `
    .currency { display: flex; align-items: center; border: 1px solid var(--color-border); border-radius: 6px; background: #fff; }
    .currency:focus-within { box-shadow: var(--focus-ring); }
    .currency.is-invalid { border-color: var(--color-danger); }
    .currency__prefix { padding: 0 4px 0 12px; color: var(--color-text-muted); font-weight: 600; }
    .currency input { border: 0; box-shadow: none; text-align: right; }
  `,
})
export class CurrencyInput implements FormValueControl<string> {
  readonly value = model<string>('');
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly touched = input(false);
  readonly required = input(false);
  readonly inputId = input.required<string>();
  readonly describedBy = input<string>('');
  readonly touch = output<void>();

  protected readonly display = computed(() => {
    const current = this.value();
    if (!current || !Money.isValidDecimalString(current)) {
      return '';
    }
    return Money.fromDecimalString(current).formatBrl().replace('R$ ', '');
  });

  protected onInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    const digits = element.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
    const next = digits ? Money.fromCents(BigInt(digits)).toDecimalString() : '';
    this.value.set(next);
    // Mantém o texto formatado mesmo quando o valor do modelo não muda.
    element.value = this.display();
  }
}

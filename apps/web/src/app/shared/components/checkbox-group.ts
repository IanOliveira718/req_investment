import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';

/** Seleção múltipla com checkboxes (ex.: indicadores de retorno esperado). */
@Component({
  selector: 'app-checkbox-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset [attr.aria-describedby]="describedBy() || null">
      <legend class="field__label">
        {{ label() }}@if (required() || isMarkedRequired()) {<span class="required-mark" aria-hidden="true">*</span>}
      </legend>
      <div class="options" [class.is-invalid]="invalid() && touched()">
        @for (option of options(); track option) {
          <label>
            <input
              type="checkbox"
              [checked]="value().includes(option)"
              [disabled]="disabled()"
              (change)="toggle(option)"
              (blur)="touch.emit()"
            />
            {{ option }}
          </label>
        } @empty {
          <span class="text-muted">Nenhuma opção cadastrada.</span>
        }
      </div>
    </fieldset>
  `,
  styles: `
    .options { display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 10px 12px; border: 1px solid var(--color-border); border-radius: 6px; background: #fff; }
    .options.is-invalid { border-color: var(--color-danger); }
    label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
    input { width: 18px; height: 18px; }
  `,
})
export class CheckboxGroup implements FormValueControl<string[]> {
  readonly value = model<string[]>([]);
  readonly options = input.required<readonly string[]>();
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly touched = input(false);
  readonly required = input(false);
  /** Exibe o asterisco de obrigatório (a validação vem do schema do formulário). */
  readonly isMarkedRequired = input(true);
  readonly describedBy = input<string>('');
  readonly touch = output<void>();

  protected toggle(option: string): void {
    const current = this.value();
    this.value.set(current.includes(option) ? current.filter((item) => item !== option) : [...current, option]);
    this.touch.emit();
  }
}

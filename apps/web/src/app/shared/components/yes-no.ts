import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';

let nextId = 0;

/** Seleção Sim/Não com botões de rádio acessíveis (grupo com legenda). */
@Component({
  selector: 'app-yes-no',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="yes-no" [attr.aria-describedby]="describedBy() || null" [attr.aria-invalid]="invalid() && touched()">
      <legend class="field__label">
        {{ label() }}@if (required() || isMarkedRequired()) {<span class="required-mark" aria-hidden="true">*</span>}
      </legend>
      <div class="yes-no__options" [class.is-invalid]="invalid() && touched()">
        <label [class.is-checked]="value() === true">
          <input type="radio" [name]="groupName" [checked]="value() === true" [disabled]="disabled()" (change)="select(true)" (blur)="touch.emit()" />
          Sim
        </label>
        <label [class.is-checked]="value() === false">
          <input type="radio" [name]="groupName" [checked]="value() === false" [disabled]="disabled()" (change)="select(false)" (blur)="touch.emit()" />
          Não
        </label>
      </div>
    </fieldset>
  `,
  styles: `
    .yes-no { display: flex; flex-direction: column; gap: 6px; }
    .yes-no__options { display: inline-flex; border: 1px solid var(--color-border); border-radius: 6px; overflow: hidden; width: fit-content; }
    .yes-no__options.is-invalid { border-color: var(--color-danger); }
    label { display: flex; align-items: center; gap: 6px; padding: 8px 18px; cursor: pointer; min-height: 42px; background: #fff; }
    label + label { border-left: 1px solid var(--color-border); }
    label.is-checked { background: var(--color-primary); color: #fff; font-weight: 600; }
    label:focus-within { box-shadow: inset var(--focus-ring); }
    input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  `,
})
export class YesNo implements FormValueControl<boolean | null> {
  readonly value = model<boolean | null>(null);
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly invalid = input(false);
  readonly touched = input(false);
  readonly required = input(false);
  /** Exibe o asterisco de obrigatório (a validação vem do schema do formulário). */
  readonly isMarkedRequired = input(true);
  readonly describedBy = input<string>('');
  readonly touch = output<void>();
  protected readonly groupName = `yes-no-${nextId++}`;

  protected select(choice: boolean): void {
    this.value.set(choice);
    this.touch.emit();
  }
}

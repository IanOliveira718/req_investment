import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

interface MessageLike {
  readonly message?: string;
}

/** Mensagem de erro de um campo, ligada ao input via aria-describedby. */
@Component({
  selector: 'app-field-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (show() && firstMessage()) {
      <p class="field-error" [id]="errorId()">{{ firstMessage() }}</p>
    }
  `,
})
export class FieldError {
  readonly errors = input.required<readonly MessageLike[]>();
  readonly show = input.required<boolean>();
  readonly errorId = input.required<string>();

  protected readonly firstMessage = computed(() => this.errors()[0]?.message ?? (this.errors().length ? 'Campo inválido' : ''));
}

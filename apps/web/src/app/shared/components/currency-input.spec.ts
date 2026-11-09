import { Component, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { CurrencyInput } from './currency-input';

@Component({
  imports: [CurrencyInput, FormField],
  template: `
    <label for="amount">Valor</label>
    <app-currency-input inputId="amount" [formField]="amountForm.amount" />
    <output data-testid="model">{{ model().amount }}</output>
  `,
})
class HostComponent {
  readonly model = signal({ amount: '' });
  readonly amountForm = form(this.model);
}

describe('CurrencyInput', () => {
  it('deve formatar em reais e gravar o valor decimal do contrato', async () => {
    // Arrange
    const user = userEvent.setup();
    await render(HostComponent);
    const input = screen.getByLabelText('Valor');

    // Act
    await user.type(input, '123456');

    // Assert
    expect(input).toHaveProperty('value', '1.234,56');
    expect(screen.getByTestId('model').textContent).toBe('1234.56');
  });

  it('deve ignorar caracteres não numéricos', async () => {
    const user = userEvent.setup();
    await render(HostComponent);
    const input = screen.getByLabelText('Valor');

    await user.type(input, 'a1b0');

    expect(screen.getByTestId('model').textContent).toBe('0.10');
  });
});

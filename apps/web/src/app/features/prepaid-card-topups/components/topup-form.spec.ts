import { provideHttpClient } from '@angular/common/http';
import type { FormOptionsResponse } from '@reqinv/contracts';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { TopupForm } from './topup-form';
import { emptyTopupForm } from './topup-form.model';

const OPTIONS: FormOptionsResponse = {
  directorates: [],
  areas: [],
  costCenters: [
    { id: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b04', code: '3001', name: 'Linha 1', areaId: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b02', isActive: true },
  ],
  lookups: {
    INVESTMENT_CHARACTERISTIC: [],
    RETURN_INDICATOR: [],
    ASSET_DESCRIPTION: [],
    ORDER_DESCRIPTION: [],
    EXPENSE_CATEGORY: ['Combustível'],
  },
};

async function renderForm() {
  await render(TopupForm, {
    inputs: { options: OPTIONS, initialValue: emptyTopupForm() },
    providers: [provideHttpClient()],
  });
  return { user: userEvent.setup() };
}

describe('TopupForm', () => {
  it('deve renderizar o formulário vazio sem travar (valor de recarga acompanha total zero)', async () => {
    // Arrange / Act
    await renderForm();

    // Assert
    expect(screen.getByRole('heading', { name: 'Despesas do período' })).toBeTruthy();
    expect((screen.getByLabelText(/Valor solicitado/) as HTMLInputElement).value).toBe('');
  }, 10_000);

  it('deve sugerir o total das despesas como valor de recarga', async () => {
    // Arrange
    const { user } = await renderForm();

    // Act
    await user.type(screen.getByLabelText('Linha 1 — Valor'), '150,00');

    // Assert
    expect((screen.getByLabelText(/Valor solicitado/) as HTMLInputElement).value).toContain('150,00');
  }, 10_000);
});

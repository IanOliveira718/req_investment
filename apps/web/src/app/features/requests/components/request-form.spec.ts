import type { FormOptionsResponse } from '@reqinv/contracts';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { RequestForm } from './request-form';
import { emptyRequestForm } from './request-form.model';

const OPTIONS: FormOptionsResponse = {
  directorates: [{ id: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b01', name: 'Diretoria Industrial', isActive: true }],
  areas: [
    { id: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b02', name: 'Produção', directorateId: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b01', validationKey: null, isControladoria: false },
    { id: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b03', name: 'TI', directorateId: null, validationKey: 'TI', isControladoria: false },
  ],
  costCenters: [
    { id: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b04', code: '3001', name: 'Linha 1', areaId: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b02', isActive: true },
  ],
  lookups: {
    INVESTMENT_CHARACTERISTIC: ['Expansão'],
    RETURN_INDICATOR: ['Redução de custo'],
    ASSET_DESCRIPTION: ['Equipamentos'],
    ORDER_DESCRIPTION: ['Aquisição de equipamento'],
  },
};

async function renderForm() {
  const submitted = vi.fn();
  await render(RequestForm, {
    inputs: { options: OPTIONS, initialValue: emptyRequestForm(), requesterName: 'Paula Produção' },
    on: { submitted },
  });
  return { submitted, user: userEvent.setup() };
}

function budgetQuestion(): HTMLElement {
  return screen.getByRole('group', { name: /Consta Orçamento 2026\?/ });
}

describe('RequestForm', () => {
  it('deve exibir a caracterização do investimento quando "Consta Orçamento 2026" for Não', async () => {
    // Arrange
    const { user } = await renderForm();

    // Act
    await user.click(within(budgetQuestion()).getByLabelText('Não'));

    // Assert
    expect(screen.getByRole('heading', { name: 'Caracterização do Investimento' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Pedido Orçamentário' })).toBeNull();
  });

  it('deve trocar para o pedido orçamentário sem recarregar quando a resposta mudar para Sim', async () => {
    const { user } = await renderForm();

    await user.click(within(budgetQuestion()).getByLabelText('Não'));
    await user.click(within(budgetQuestion()).getByLabelText('Sim'));

    expect(screen.getByRole('heading', { name: 'Pedido Orçamentário' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Caracterização do Investimento' })).toBeNull();
    expect(screen.getByLabelText(/Estimativa de Gasto Orçamentário/)).toBeTruthy();
  });

  it('deve permitir no máximo cinco itens', async () => {
    const { user } = await renderForm();
    await user.click(within(budgetQuestion()).getByLabelText('Não'));
    const addButton = screen.getByRole('button', { name: '+ Adicionar item' });

    for (let click = 0; click < 4; click++) {
      await user.click(addButton);
    }

    expect(screen.getAllByLabelText(/Descrição do item/)).toHaveLength(5);
    expect(addButton).toHaveProperty('disabled', true);
  });

  it('deve listar os campos obrigatórios e não enviar quando o formulário estiver vazio', async () => {
    const { user, submitted } = await renderForm();

    await user.click(screen.getByRole('button', { name: 'Enviar solicitação' }));

    const summary = screen.getByRole('alert');
    expect(within(summary).getByText('Selecione a diretoria')).toBeTruthy();
    expect(submitted).not.toHaveBeenCalled();
  });

  it('deve mostrar no fluxo previsto a área responsável pela validação marcada', async () => {
    const { user } = await renderForm();

    await user.click(within(screen.getByRole('group', { name: /Necessita validação TI\?/ })).getByLabelText('Sim'));

    const flow = screen.getByRole('complementary', { name: 'Fluxo de aprovação previsto' });
    expect(within(flow).getByText('TI')).toBeTruthy();
  });
});

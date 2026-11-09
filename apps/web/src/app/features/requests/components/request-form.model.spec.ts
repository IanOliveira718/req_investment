import { investmentRequestPayloadSchema } from '@reqinv/contracts';
import { emptyRequestForm, RequestFormModel, toPayload } from './request-form.model';

function filledModel(isInBudget2026: boolean): RequestFormModel {
  return {
    ...emptyRequestForm(),
    directorateId: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b01',
    areaId: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b02',
    costCenterId: '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b04',
    isInBudget2026,
    investmentCharacteristic: 'Expansão',
    returnIndicators: ['Redução de custo'],
    validations: { regulatorios: false, diretoriaOperacoes: false, areaProjetos: false, seguranca: false, qualidade: false, ti: true },
    isNewProject: false,
    accountingItem: ' 1.2.03 ',
    assetDescription: 'Equipamentos',
    items: [{ quantity: 2, description: 'Notebook' }],
    projectEndEstimate: '2026-12-31',
    spendEstimate: '1500.00',
    justification: 'Substituição de equipamentos obsoletos.',
    orders: [{ description: 'Aquisição de equipamento', detail: 'Servidor' }],
    budgetedSpendEstimate: '1000.00',
    currentSpendEstimate: '1100.00',
  };
}

describe('toPayload', () => {
  it('deve enviar apenas a estrutura de caracterização quando não consta no orçamento', () => {
    // Arrange / Act
    const payload = toPayload(filledModel(false));

    // Assert
    expect(investmentRequestPayloadSchema.safeParse(payload).success).toBe(true);
    expect(payload).not.toHaveProperty('orders');
    expect(payload).toMatchObject({ accountingItem: '1.2.03', projectName: null });
  });

  it('deve enviar apenas a estrutura de pedido orçamentário quando consta no orçamento', () => {
    const payload = toPayload(filledModel(true));

    expect(investmentRequestPayloadSchema.safeParse(payload).success).toBe(true);
    expect(payload).not.toHaveProperty('items');
  });
});

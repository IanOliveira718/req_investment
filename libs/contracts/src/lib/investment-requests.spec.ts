import {
  investmentRequestFormSchema,
  investmentRequestPayloadSchema,
  decideStepRequestSchema,
} from './investment-requests';

const UUID = '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b11';

function baseCommon() {
  return {
    directorateId: UUID,
    areaId: UUID,
    costCenterId: UUID,
    investmentCharacteristic: 'Expansão',
    returnIndicators: ['Redução de custo'],
    validations: {
      regulatorios: false,
      diretoriaOperacoes: false,
      areaProjetos: false,
      seguranca: true,
      qualidade: false,
      ti: true,
    },
    isNewProject: false,
    projectName: null,
    accountingItem: '1.2.03',
    assetDescription: 'Equipamento',
  };
}

describe('investmentRequestPayloadSchema', () => {
  it('deve aceitar a estrutura de caracterização quando não consta no orçamento', () => {
    // Arrange
    const payload = {
      ...baseCommon(),
      isInBudget2026: false,
      items: [{ quantity: 2, description: 'Notebook' }],
      projectEndEstimate: '2026-12-31',
      spendEstimate: '15000.00',
      justification: 'Substituição de equipamentos obsoletos da equipe.',
    };

    // Act
    const result = investmentRequestPayloadSchema.safeParse(payload);

    // Assert
    expect(result.success).toBe(true);
  });

  it('deve rejeitar campos da estrutura de pedido orçamentário quando não consta no orçamento', () => {
    const payload = {
      ...baseCommon(),
      isInBudget2026: false,
      items: [{ quantity: 1, description: 'Notebook' }],
      projectEndEstimate: '2026-12-31',
      spendEstimate: '10.00',
      justification: 'Justificativa suficientemente longa.',
      orders: [],
    };

    const result = investmentRequestPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
  });

  it('deve exigir o nome do projeto quando é projeto novo', () => {
    const payload = {
      ...baseCommon(),
      isNewProject: true,
      isInBudget2026: true,
      orders: [{ description: 'Servidor', detail: 'Servidor de banco' }],
      observations: null,
      budgetedSpendEstimate: '1000.00',
      currentSpendEstimate: '1200.00',
    };

    const result = investmentRequestPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toContain('projectName');
  });

  it('deve limitar a cinco itens', () => {
    const payload = {
      ...baseCommon(),
      isInBudget2026: false,
      items: Array.from({ length: 6 }, () => ({ quantity: 1, description: 'Item' })),
      projectEndEstimate: '2026-12-31',
      spendEstimate: '10.00',
      justification: 'Justificativa suficientemente longa.',
    };

    const result = investmentRequestPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
  });

  it('deve rejeitar valor monetário zerado', () => {
    const payload = {
      ...baseCommon(),
      isInBudget2026: false,
      items: [{ quantity: 1, description: 'Item' }],
      projectEndEstimate: '2026-12-31',
      spendEstimate: '0.00',
      justification: 'Justificativa suficientemente longa.',
    };

    const result = investmentRequestPayloadSchema.safeParse(payload);

    expect(result.success).toBe(false);
  });
});

describe('investmentRequestFormSchema', () => {
  it('deve apontar erro em "Consta Orçamento 2026" quando não respondido', () => {
    const result = investmentRequestFormSchema(null).safeParse({
      ...baseCommon(),
      isInBudget2026: null,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['isInBudget2026']);
  });

  it('deve ignorar campos da estrutura não selecionada', () => {
    const result = investmentRequestFormSchema(true).safeParse({
      ...baseCommon(),
      isInBudget2026: true,
      orders: [{ description: 'Servidor', detail: 'Detalhe' }],
      observations: null,
      budgetedSpendEstimate: '1000.00',
      currentSpendEstimate: '900.00',
      items: [{ quantity: 0, description: '' }],
    });

    expect(result.success).toBe(true);
  });
});

describe('decideStepRequestSchema', () => {
  it('deve exigir comentário ao rejeitar', () => {
    const result = decideStepRequestSchema.safeParse({
      areaId: UUID,
      decision: 'REJECT',
      comment: null,
    });

    expect(result.success).toBe(false);
  });
});

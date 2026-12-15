import {
  fiscalExpenseDecisionSchema,
  TopupExpenseInput,
  TopupPayloadInput,
  topupPayloadSchema,
  topupSubmissionIssues,
} from './prepaid-card-topups';

const ATTACHMENT_A = '019b1c2e-0000-7000-8000-000000000001';
const ATTACHMENT_B = '019b1c2e-0000-7000-8000-000000000002';
const ATTACHMENT_C = '019b1c2e-0000-7000-8000-000000000003';
const COST_CENTER = '019b1c2e-0000-7000-8000-000000000010';
const VALID_NFE_KEY = '35241211222333000181550010000906281000000013';

function expense(overrides: Partial<TopupExpenseInput> = {}): TopupExpenseInput {
  return {
    id: null,
    issueDate: '2026-12-02',
    nfNumber: '90628',
    nfSeries: '1',
    holderName: 'Maria Souza',
    amount: '150.00',
    supplierName: 'Posto Exemplo Ltda',
    observation: '',
    costCenterId: COST_CENTER,
    supplierDocument: '11.222.333/0001-81',
    documentType: 'NFE',
    accessKey: VALID_NFE_KEY,
    category: 'Combustível',
    description: 'Abastecimento em visita a cliente',
    attachmentId: ATTACHMENT_A,
    ...overrides,
  };
}

function payload(overrides: Partial<TopupPayloadInput> = {}): TopupPayloadInput {
  return {
    cardIssuer: 'Alelo',
    cardLastDigits: '1234',
    holderName: 'Maria Souza',
    holderEmail: 'maria@example.com',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-10',
    requestedAmount: '150.00',
    requestedAmountJustification: '',
    observations: '',
    balanceAttachmentId: ATTACHMENT_B,
    statementAttachmentIds: [ATTACHMENT_C],
    expenses: [expense()],
    ...overrides,
  };
}

function issuesOf(input: TopupPayloadInput) {
  return topupSubmissionIssues(topupPayloadSchema.parse(input)).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
}

describe('recarga de cartão — regras de envio', () => {
  it('deve aceitar uma solicitação completa', () => {
    expect(issuesOf(payload())).toEqual([]);
  });

  it('deve aceitar rascunho com campos vazios e normalizá-los para null', () => {
    const parsed = topupPayloadSchema.parse(payload({ cardIssuer: '', expenses: [expense({ amount: '', supplierDocument: '' })] }));

    expect(parsed.cardIssuer).toBeNull();
    expect(parsed.expenses[0].amount).toBeNull();
    expect(parsed.expenses[0].supplierDocument).toBeNull();
  });

  it('deve exigir a nota de cada despesa, o print do saldo e ao menos um extrato', () => {
    const issues = issuesOf(payload({ balanceAttachmentId: '', statementAttachmentIds: [], expenses: [expense({ attachmentId: '' })] }));

    expect(issues).toEqual(
      expect.arrayContaining([
        'balanceAttachmentId: Anexe o print do saldo do cartão',
        'statementAttachmentIds: Anexe ao menos um print do extrato das compras',
        'expenses.0.attachmentId: Anexe a nota fiscal da compra',
      ]),
    );
  });

  it('deve exigir a chave de acesso para NF-e e aceitar recibo sem chave', () => {
    expect(issuesOf(payload({ expenses: [expense({ accessKey: '' })] }))).toContain(
      'expenses.0.accessKey: Informe a chave de acesso (obrigatória para NF-e e NFC-e)',
    );
    expect(issuesOf(payload({ expenses: [expense({ accessKey: '', documentType: 'RECIBO' })] }))).toEqual([]);
  });

  it('deve recusar chave de acesso de outro modelo de documento', () => {
    expect(issuesOf(payload({ expenses: [expense({ documentType: 'NFCE' })] }))).toContain(
      'expenses.0.accessKey: A chave de acesso não corresponde ao tipo de documento',
    );
  });

  it('deve recusar data de emissão fora do período', () => {
    expect(issuesOf(payload({ expenses: [expense({ issueDate: '2026-11-30' })] }))).toContain(
      'expenses.0.issueDate: A data de emissão está fora do período informado',
    );
  });

  it('deve acusar nota duplicada na própria grade', () => {
    const issues = issuesOf(
      payload({ requestedAmount: '300.00', expenses: [expense(), expense({ nfNumber: '090628', accessKey: '', documentType: 'RECIBO' })] }),
    );

    expect(issues).toContain('expenses.1.nfNumber: Nota duplicada na grade (mesma nota da linha 1)');
  });

  it('deve exigir justificativa quando o valor solicitado for diferente do total', () => {
    expect(issuesOf(payload({ requestedAmount: '200.00' }))[0]).toMatch(/^requestedAmountJustification:/);
    expect(issuesOf(payload({ requestedAmount: '200.00', requestedAmountJustification: 'Inclui saldo para a próxima viagem' }))).toEqual([]);
  });

  it('deve rejeitar CNPJ do fornecedor com dígito inválido', () => {
    const result = topupPayloadSchema.safeParse(payload({ expenses: [expense({ supplierDocument: '11.222.333/0001-82' })] }));

    expect(result.success).toBe(false);
  });
});

describe('recarga de cartão — decisão fiscal', () => {
  const base = { id: ATTACHMENT_A, documentType: 'NFE', rejectionDetail: '', supplierRegistration: '', protheusSupplierCode: '', protheusSupplierStore: '' };

  it('deve exigir motivo na rejeição', () => {
    const result = fiscalExpenseDecisionSchema.safeParse({ ...base, decision: 'REJECT', rejectionReason: '' });

    expect(result.success).toBe(false);
  });

  it('deve exigir código e loja do Protheus no aceite', () => {
    const missing = fiscalExpenseDecisionSchema.safeParse({ ...base, decision: 'ACCEPT', rejectionReason: '' });
    const complete = fiscalExpenseDecisionSchema.safeParse({
      ...base,
      decision: 'ACCEPT',
      rejectionReason: '',
      supplierRegistration: 'ALREADY_REGISTERED',
      protheusSupplierCode: 'F00123',
      protheusSupplierStore: '01',
    });

    expect(missing.success).toBe(false);
    expect(complete.success).toBe(true);
  });
});

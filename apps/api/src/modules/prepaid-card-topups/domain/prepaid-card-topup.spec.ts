import type { TopupPayload } from '@reqinv/contracts';
import { AccessDeniedError } from '../../../shared/domain/domain-error';
import { FiscalDecision, PrepaidCardTopup, type TopupState } from './prepaid-card-topup';
import { TopupSelfApprovalError, TopupStatusError, TopupValidationError } from './prepaid-card-topup.errors';

const NOW = new Date('2026-12-15T15:00:00Z');
const REQUESTER = 'user-requester';
const CONTABIL = 'user-contabil';
const FISCAL = 'user-fiscal';
const FINANCEIRO = 'user-financeiro';
const NFE_KEY = '35241211222333000181550010000906281000000013';

function expense(overrides: Partial<TopupPayload['expenses'][number]> = {}): TopupPayload['expenses'][number] {
  return {
    id: null,
    issueDate: '2026-12-02',
    nfNumber: '90628',
    nfSeries: '1',
    holderName: 'Maria Portadora',
    amount: '150.00',
    supplierName: 'Posto Exemplo',
    observation: null,
    costCenterId: '0193a000-0000-7000-8000-000000000001',
    supplierDocument: '11222333000181',
    documentType: 'NFE',
    accessKey: NFE_KEY,
    category: 'Combustível',
    description: 'Abastecimento',
    attachmentId: '0193a000-0000-7000-8000-0000000000a1',
    ...overrides,
  };
}

function payload(overrides: Partial<TopupPayload> = {}): TopupPayload {
  return {
    cardIssuer: 'Ticket',
    cardLastDigits: '1234',
    holderName: 'Maria Portadora',
    holderEmail: 'maria@example.com',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-10',
    requestedAmount: '250.00',
    requestedAmountJustification: null,
    observations: null,
    balanceAttachmentId: '0193a000-0000-7000-8000-0000000000b1',
    statementAttachmentIds: ['0193a000-0000-7000-8000-0000000000c1'],
    expenses: [
      expense(),
      expense({ nfNumber: '777', accessKey: null, documentType: 'RECIBO', amount: '100.00', attachmentId: '0193a000-0000-7000-8000-0000000000a2' }),
    ],
    ...overrides,
  };
}

/** Simula a gravação: o repositório atribui ids às linhas e a versão. */
function persisted(topup: PrepaidCardTopup): PrepaidCardTopup {
  const state = structuredClone(topup.snapshot) as TopupState;
  state.id = state.id ?? 'topup-1';
  state.version = NOW;
  state.expenses = state.expenses.map((line, index) => ({ ...line, id: line.id ?? `expense-${index + 1}` }));
  return PrepaidCardTopup.restore(state);
}

function submitted(): PrepaidCardTopup {
  const topup = persisted(PrepaidCardTopup.createDraft(REQUESTER, payload()));
  topup.submit(REQUESTER, NOW);
  topup.pullEvents();
  return topup;
}

const ACCOUNTING = {
  document: 'LOTE-123',
  date: '2026-12-14',
  notes: null,
  expenses: [
    { id: 'expense-1', accountingAccount: '3.1.01', costCenterId: '0193a000-0000-7000-8000-000000000001' },
    { id: 'expense-2', accountingAccount: '3.1.02', costCenterId: '0193a000-0000-7000-8000-000000000001' },
  ],
};

function accept(id: string): FiscalDecision {
  return {
    expenseId: id,
    decision: 'ACCEPT',
    rejectionReason: null,
    rejectionDetail: null,
    supplierRegistration: 'ALREADY_REGISTERED',
    protheusSupplierCode: 'F00012',
    protheusSupplierStore: '01',
    documentType: 'NFE',
  };
}

function reject(id: string): FiscalDecision {
  return { ...accept(id), decision: 'REJECT', rejectionReason: 'ILLEGIBLE', supplierRegistration: null, protheusSupplierCode: null, protheusSupplierStore: null };
}

describe('PrepaidCardTopup', () => {
  describe('Etapa 1 — solicitante', () => {
    it('deve criar a solicitação como rascunho', () => {
      // Arrange / Act
      const topup = PrepaidCardTopup.createDraft(REQUESTER, payload({ cardIssuer: null }));

      // Assert
      expect(topup.snapshot.status).toBe('DRAFT');
      expect(topup.pullEvents()).toEqual([{ type: 'created' }]);
    });

    it('deve recusar o envio de rascunho incompleto com a mensagem do primeiro problema', () => {
      // Arrange
      const topup = persisted(PrepaidCardTopup.createDraft(REQUESTER, payload({ cardIssuer: null })));

      // Act / Assert
      expect(() => topup.submit(REQUESTER, NOW)).toThrow(new TopupValidationError('topup-incomplete', 'Informe a operadora do cartão'));
    });

    it('deve enviar ao Contábil quando o formulário está completo', () => {
      // Arrange
      const topup = persisted(PrepaidCardTopup.createDraft(REQUESTER, payload()));

      // Act
      topup.submit(REQUESTER, NOW);

      // Assert
      expect(topup.snapshot.status).toBe('PENDING_ACCOUNTING');
      expect(topup.snapshot.submittedAt).toBe(NOW);
      expect(topup.pullEvents()).toEqual([{ type: 'submitted', isResubmission: false, reviewedCount: 2 }]);
    });

    it('deve impedir que outra pessoa altere o rascunho', () => {
      // Arrange
      const topup = persisted(PrepaidCardTopup.createDraft(REQUESTER, payload()));

      // Act / Assert
      expect(() => topup.updateDraft(CONTABIL, payload())).toThrow(AccessDeniedError);
    });
  });

  describe('Etapa 2 — Contábil', () => {
    it('deve impedir que o próprio solicitante conclua o lançamento contábil', () => {
      // Arrange
      const topup = submitted();

      // Act / Assert
      expect(() => topup.concludeAccounting(REQUESTER, ACCOUNTING, NOW)).toThrow(TopupSelfApprovalError);
    });

    it('deve exigir conta contábil de todas as notas em análise', () => {
      // Arrange
      const topup = submitted();

      // Act / Assert
      expect(() => topup.concludeAccounting(CONTABIL, { ...ACCOUNTING, expenses: ACCOUNTING.expenses.slice(0, 1) }, NOW)).toThrow(
        TopupValidationError,
      );
    });

    it('deve gravar contas contábeis e seguir para o Fiscal', () => {
      // Arrange
      const topup = submitted();

      // Act
      topup.concludeAccounting(CONTABIL, ACCOUNTING, NOW);

      // Assert
      expect(topup.snapshot.status).toBe('PENDING_FISCAL');
      expect(topup.snapshot.expenses.map((line) => line.accountingAccount)).toEqual(['3.1.01', '3.1.02']);
      expect(topup.snapshot.accounting).toMatchObject({ document: 'LOTE-123', accountedById: CONTABIL });
    });

    it('deve devolver ao solicitante com o motivo', () => {
      // Arrange
      const topup = submitted();

      // Act
      topup.returnFromAccounting(CONTABIL, 'Falta o extrato de dezembro');

      // Assert
      expect(topup.snapshot).toMatchObject({ status: 'RETURNED', returnedFrom: 'ACCOUNTING', returnReason: 'Falta o extrato de dezembro' });
    });
  });

  describe('Etapa 3 — Fiscal', () => {
    function inFiscal(): PrepaidCardTopup {
      const topup = submitted();
      topup.concludeAccounting(CONTABIL, ACCOUNTING, NOW);
      topup.pullEvents();
      return topup;
    }

    it('deve seguir para o Financeiro quando todas as notas forem aceitas', () => {
      // Arrange
      const topup = inFiscal();

      // Act
      topup.concludeFiscal(FISCAL, [accept('expense-1'), accept('expense-2')], NOW);

      // Assert
      expect(topup.snapshot.status).toBe('PENDING_TOPUP');
      expect(topup.snapshot.expenses.every((line) => line.fiscal.status === 'ACCEPTED')).toBe(true);
    });

    it('deve devolver ao solicitante quando alguma nota for rejeitada', () => {
      // Arrange
      const topup = inFiscal();

      // Act
      topup.concludeFiscal(FISCAL, [accept('expense-1'), reject('expense-2')], NOW);

      // Assert
      expect(topup.snapshot).toMatchObject({ status: 'RETURNED', returnedFrom: 'FISCAL' });
      expect(topup.pullEvents().map((event) => event.type)).toEqual(['fiscal-concluded', 'returned']);
    });

    it('deve exigir código e loja do fornecedor para aceitar a nota', () => {
      // Arrange
      const topup = inFiscal();

      // Act / Assert
      expect(() =>
        topup.concludeFiscal(FISCAL, [{ ...accept('expense-1'), protheusSupplierStore: null }, accept('expense-2')], NOW),
      ).toThrow(new TopupValidationError('supplier-not-registered', 'Informe código e loja do fornecedor no Protheus para aceitar a nota'));
    });

    it('deve travar notas aceitas e reenviar só as não aceitas para nova análise', () => {
      // Arrange
      const topup = inFiscal();
      topup.concludeFiscal(FISCAL, [accept('expense-1'), reject('expense-2')], NOW);
      const fixed = payload({
        expenses: [
          { ...expense(), id: 'expense-1' },
          { ...expense({ nfNumber: '778', accessKey: null, documentType: 'RECIBO', amount: '100.00' }), id: 'expense-2' },
        ],
      });

      // Act
      topup.submit(REQUESTER, NOW);

      // Assert
      expect(topup.snapshot.status).toBe('PENDING_ACCOUNTING');
      expect(topup.snapshot.expenses.map((line) => line.fiscal.status)).toEqual(['ACCEPTED', 'PENDING']);
      expect(() => topup.updateDraft(REQUESTER, fixed)).toThrow(TopupStatusError);
    });

    it('deve impedir alteração de nota aceita durante a devolução', () => {
      // Arrange
      const topup = inFiscal();
      topup.concludeFiscal(FISCAL, [accept('expense-1'), reject('expense-2')], NOW);
      const changedAccepted = payload({
        expenses: [{ ...expense({ amount: '999.00' }), id: 'expense-1' }, { ...expense({ nfNumber: '778' }), id: 'expense-2' }],
      });

      // Act / Assert
      expect(() => topup.updateDraft(REQUESTER, changedAccepted)).toThrow(
        new TopupValidationError('accepted-expense-locked', 'Notas aceitas pelo Fiscal não podem ser alteradas'),
      );
    });

    it('deve impedir a remoção de nota aceita durante a devolução', () => {
      // Arrange
      const topup = inFiscal();
      topup.concludeFiscal(FISCAL, [accept('expense-1'), reject('expense-2')], NOW);

      // Act / Assert
      expect(() => topup.updateDraft(REQUESTER, payload({ expenses: [{ ...expense({ nfNumber: '778' }), id: 'expense-2' }] }))).toThrow(
        new TopupValidationError('accepted-expense-locked', 'Notas aceitas pelo Fiscal não podem ser removidas'),
      );
    });
  });

  describe('Etapa 4 — Financeiro', () => {
    function pendingTopup(): PrepaidCardTopup {
      const topup = submitted();
      topup.concludeAccounting(CONTABIL, ACCOUNTING, NOW);
      topup.concludeFiscal(FISCAL, [accept('expense-1'), accept('expense-2')], NOW);
      topup.pullEvents();
      return topup;
    }

    it('deve exigir justificativa quando o valor recarregado difere do solicitado', () => {
      // Arrange
      const topup = pendingTopup();

      // Act / Assert
      expect(() =>
        topup.registerTopup(FINANCEIRO, { amount: '200.00', date: '2026-12-15', justification: null, receiptAttachmentIds: ['r1'] }),
      ).toThrow(TopupValidationError);
    });

    it('deve registrar a recarga e aguardar o envio agendado', () => {
      // Arrange
      const topup = pendingTopup();

      // Act
      topup.registerTopup(FINANCEIRO, { amount: '250', date: '2026-12-15', justification: null, receiptAttachmentIds: ['r1'] });

      // Assert
      expect(topup.snapshot.status).toBe('TOPUP_SCHEDULED');
      expect(topup.snapshot.topup).toEqual({ amount: '250.00', date: '2026-12-15', justification: null, byId: FINANCEIRO });
    });

    it('deve impedir que o solicitante registre a própria recarga', () => {
      // Arrange
      const topup = pendingTopup();

      // Act / Assert
      expect(() =>
        topup.registerTopup(REQUESTER, { amount: '250.00', date: '2026-12-15', justification: null, receiptAttachmentIds: ['r1'] }),
      ).toThrow(TopupSelfApprovalError);
    });
  });

  describe('Cancelamento', () => {
    it('deve permitir que o solicitante cancele a devolvida e impedir depois do envio', () => {
      // Arrange
      const draft = persisted(PrepaidCardTopup.createDraft(REQUESTER, payload()));
      const inAnalysis = submitted();

      // Act
      draft.cancel({ userId: REQUESTER, isAdminEditor: false }, null);

      // Assert
      expect(draft.snapshot.status).toBe('CANCELED');
      expect(() => inAnalysis.cancel({ userId: REQUESTER, isAdminEditor: false }, null)).toThrow(TopupStatusError);
    });

    it('deve permitir que o administrador cancele antes da recarga', () => {
      // Arrange
      const topup = submitted();

      // Act
      topup.cancel({ userId: 'admin', isAdminEditor: true }, 'Cartão bloqueado');

      // Assert
      expect(topup.pullEvents()).toEqual([{ type: 'canceled', comment: 'Cartão bloqueado', byAdmin: true }]);
    });
  });
});

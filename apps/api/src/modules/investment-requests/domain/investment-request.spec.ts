import { Money } from '@reqinv/br-utils';
import { AccessDeniedError } from '../../../shared/domain/domain-error';
import { Actor, InvestmentRequest, ValidatorArea } from './investment-request';
import {
  InvalidStatusTransitionError,
  MissingValidatorAreaError,
  NotAnApproverError,
  SelfApprovalError,
} from './investment-request.errors';
import { InvestmentDetails } from './investment-details';
import { formatRequestCode, parseRequestCodeSearch } from './request-code';

const NOW = new Date('2026-11-06T15:00:00Z');
const CONTROLADORIA = 'area-controladoria';
const TI = 'area-ti';
const SEGURANCA = 'area-seguranca';
const REQUESTER: Actor = { userId: 'user-requester', areaIds: [] };
const CONTROLLER: Actor = { userId: 'user-controller', areaIds: [CONTROLADORIA] };
const TI_APPROVER: Actor = { userId: 'user-ti', areaIds: [TI] };
const SECURITY_APPROVER: Actor = { userId: 'user-seg', areaIds: [SEGURANCA] };
const VALIDATORS: ValidatorArea[] = [
  { areaId: TI, validationKey: 'TI' },
  { areaId: SEGURANCA, validationKey: 'SEGURANCA' },
];

function details(overrides: Partial<InvestmentDetails> = {}): InvestmentDetails {
  return {
    directorateId: 'dir-1',
    areaId: 'area-req',
    costCenterId: 'cc-1',
    isInBudget2026: false,
    investmentCharacteristic: 'Expansão',
    returnIndicators: ['Redução de custo'],
    requiredValidations: ['TI', 'SEGURANCA'],
    isNewProject: false,
    projectName: null,
    accountingItem: '1.2.03',
    assetDescription: 'Equipamento',
    items: [{ quantity: 1, description: 'Notebook' }],
    projectEndEstimate: '2026-12-31',
    spendEstimate: Money.fromDecimalString('1000.00'),
    justification: 'Substituição de equipamentos obsoletos.',
    orders: [],
    observations: null,
    budgetedSpendEstimate: null,
    currentSpendEstimate: null,
    ...overrides,
  };
}

function submitted(overrides: Partial<InvestmentDetails> = {}): InvestmentRequest {
  const request = InvestmentRequest.submit({
    requesterId: REQUESTER.userId,
    details: details(overrides),
    controladoriaAreaId: CONTROLADORIA,
  });
  request.pullEvents();
  return request;
}

function approveByControladoria(request: InvestmentRequest): void {
  request.decide({
    actor: CONTROLLER,
    areaId: CONTROLADORIA,
    decision: 'APPROVE',
    comment: null,
    now: NOW,
    validatorAreas: VALIDATORS,
  });
}

describe('InvestmentRequest', () => {
  it('deve iniciar na Controladoria com evento de criação', () => {
    // Arrange / Act
    const request = InvestmentRequest.submit({
      requesterId: REQUESTER.userId,
      details: details(),
      controladoriaAreaId: CONTROLADORIA,
    });

    // Assert
    expect(request.status).toBe('PENDING_CONTROLADORIA');
    expect(request.snapshot().steps).toEqual([expect.objectContaining({ areaId: CONTROLADORIA, status: 'PENDING' })]);
    expect(request.pullEvents()).toEqual([{ type: 'created' }]);
  });

  it('deve encaminhar para as áreas marcadas após aprovação da Controladoria', () => {
    const request = submitted();

    approveByControladoria(request);

    expect(request.status).toBe('PENDING_AREAS');
    expect(request.snapshot().steps.filter((step) => step.stage === 'AREA').map((step) => step.areaId)).toEqual([
      TI,
      SEGURANCA,
    ]);
    expect(request.pullEvents()).toEqual([
      { type: 'controladoria-approved', comment: null, nextAreaIds: [TI, SEGURANCA] },
    ]);
  });

  it('deve aprovar direto quando nenhuma validação é necessária', () => {
    const request = submitted({ requiredValidations: [] });

    approveByControladoria(request);

    expect(request.status).toBe('APPROVED');
    expect(request.pullEvents().map((event) => event.type)).toEqual(['controladoria-approved', 'approved']);
  });

  it('deve exigir área configurada para cada validação marcada', () => {
    const request = submitted({ requiredValidations: ['QUALIDADE'] });

    expect(() => approveByControladoria(request)).toThrow(MissingValidatorAreaError);
    expect(request.status).toBe('PENDING_CONTROLADORIA');
  });

  it('deve aprovar a solicitação quando todas as áreas aprovam', () => {
    const request = submitted();
    approveByControladoria(request);
    request.pullEvents();

    request.decide({ actor: TI_APPROVER, areaId: TI, decision: 'APPROVE', comment: 'ok', now: NOW, validatorAreas: [] });
    expect(request.status).toBe('PENDING_AREAS');
    request.decide({
      actor: SECURITY_APPROVER,
      areaId: SEGURANCA,
      decision: 'APPROVE',
      comment: null,
      now: NOW,
      validatorAreas: [],
    });

    expect(request.status).toBe('APPROVED');
    expect(request.snapshot().decidedAt).toEqual(NOW);
    expect(request.pullEvents().map((event) => event.type)).toEqual(['area-approved', 'area-approved', 'approved']);
  });

  it('deve encerrar como rejeitada e cancelar as etapas pendentes quando uma área rejeita', () => {
    const request = submitted();
    approveByControladoria(request);

    request.decide({
      actor: TI_APPROVER,
      areaId: TI,
      decision: 'REJECT',
      comment: 'Sem verba',
      now: NOW,
      validatorAreas: [],
    });

    expect(request.status).toBe('REJECTED');
    const securityStep = request.snapshot().steps.find((step) => step.areaId === SEGURANCA);
    expect(securityStep?.status).toBe('CANCELED');
  });

  it('deve impedir que o solicitante aprove a própria solicitação', () => {
    const request = InvestmentRequest.submit({
      requesterId: CONTROLLER.userId,
      details: details(),
      controladoriaAreaId: CONTROLADORIA,
    });

    expect(() => approveByControladoria(request)).toThrow(SelfApprovalError);
  });

  it('deve impedir decisão de quem não é responsável pela área', () => {
    const request = submitted();
    approveByControladoria(request);

    expect(() =>
      request.decide({ actor: TI_APPROVER, areaId: SEGURANCA, decision: 'APPROVE', comment: null, now: NOW, validatorAreas: [] }),
    ).toThrow(NotAnApproverError);
  });

  it('deve impedir que áreas decidam antes da Controladoria', () => {
    const request = submitted();

    expect(() =>
      request.decide({ actor: TI_APPROVER, areaId: TI, decision: 'APPROVE', comment: null, now: NOW, validatorAreas: [] }),
    ).toThrow(InvalidStatusTransitionError);
  });

  it('deve registrar as alterações feitas pela Controladoria', () => {
    const request = submitted();

    const changes = request.updateDetails(CONTROLLER, details({ spendEstimate: Money.fromDecimalString('1500.00') }));

    expect(changes).toEqual([
      { field: 'spendEstimate', before: Money.fromDecimalString('1000.00'), after: Money.fromDecimalString('1500.00') },
    ]);
    expect(request.pullEvents()).toEqual([{ type: 'updated', changes }]);
  });

  it('deve impedir alteração por quem não é da Controladoria', () => {
    const request = submitted();

    expect(() => request.updateDetails(TI_APPROVER, details())).toThrow(AccessDeniedError);
  });

  it('deve permitir ao solicitante cancelar enquanto está na Controladoria', () => {
    const request = submitted();

    request.cancel(REQUESTER, 'Mudança de planos', NOW);

    expect(request.status).toBe('CANCELED');
    expect(request.snapshot().steps[0].status).toBe('CANCELED');
  });

  it('deve impedir cancelamento após aprovação da Controladoria', () => {
    const request = submitted();
    approveByControladoria(request);

    expect(() => request.cancel(REQUESTER, null, NOW)).toThrow(InvalidStatusTransitionError);
  });
});

describe('request code', () => {
  it('deve formatar o número com o ano de São Paulo', () => {
    // 31/12 23:30 em São Paulo ainda é 2026, embora em UTC já seja 2027.
    expect(formatRequestCode(123, new Date('2027-01-01T02:30:00Z'))).toBe('REQ-2026-000123');
  });

  it('deve interpretar buscas pelo número', () => {
    expect(parseRequestCodeSearch('REQ-2026-000123')).toBe(123);
    expect(parseRequestCodeSearch('45')).toBe(45);
    expect(parseRequestCodeSearch('abc')).toBeNull();
  });
});

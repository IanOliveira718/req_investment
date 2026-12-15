import { Money } from '@reqinv/br-utils';
import type { AuthUser } from '../../../shared/application/auth-user';
import { AuditTrail, Outbox, RequestMetadata } from '../../../shared/application/ports';
import { Clock } from '../../../shared/domain/clock';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { InvestmentRequest } from '../domain/investment-request';
import { InvestmentRequestRepository, ReferenceData } from '../domain/investment-request.ports';
import { SelfApprovalError } from '../domain/investment-request.errors';
import { DecideApprovalStepUseCase } from './decide-approval-step.use-case';
import { RequestEventPublisher } from './request-event-publisher';

// Fronteira transacional é infraestrutura: no teste unitário o decorator vira no-op.
jest.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const NOW = new Date('2026-11-06T15:00:00Z');
const CONTROLADORIA = 'area-controladoria';
const REQUEST_ID = '01933b5e-7b8a-7cc0-8a4e-0d6a1f8c2b11';

function controller(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    userId: 'user-controller',
    sessionId: 'session-1',
    name: 'Carla',
    adminRole: 'NONE',
    areaIds: [CONTROLADORIA],
    isControladoria: true,
    systemRoles: [],
    ...overrides,
  };
}

function loadedRequest(requesterId = 'user-requester'): InvestmentRequest {
  return InvestmentRequest.restore({
    id: REQUEST_ID,
    seq: 1,
    status: 'PENDING_CONTROLADORIA',
    requesterId,
    details: {
      directorateId: 'dir-1',
      areaId: 'area-req',
      costCenterId: 'cc-1',
      isInBudget2026: false,
      investmentCharacteristic: 'Expansão',
      returnIndicators: ['Redução de custo'],
      requiredValidations: ['TI'],
      isNewProject: false,
      projectName: null,
      accountingItem: '1.2.03',
      assetDescription: 'Equipamento',
      items: [{ quantity: 1, description: 'Notebook' }],
      projectEndEstimate: '2026-12-31',
      spendEstimate: Money.fromDecimalString('1000.00'),
      justification: 'Justificativa suficientemente longa.',
      orders: [],
      observations: null,
      budgetedSpendEstimate: null,
      currentSpendEstimate: null,
    },
    steps: [
      { areaId: CONTROLADORIA, stage: 'CONTROLADORIA', status: 'PENDING', decidedById: null, decidedAt: null, comment: null },
    ],
    decidedAt: null,
    createdAt: NOW,
    version: NOW,
  });
}

function setup(request: InvestmentRequest | null) {
  const repository: jest.Mocked<InvestmentRequestRepository> = {
    findById: jest.fn().mockResolvedValue(request),
    create: jest.fn(),
    save: jest.fn().mockResolvedValue(undefined),
  };
  const referenceData: jest.Mocked<ReferenceData> = {
    validateHeader: jest.fn(),
    activeLookupLabels: jest.fn(),
    controladoriaAreaId: jest.fn(),
    validatorAreas: jest.fn().mockResolvedValue([{ areaId: 'area-ti', validationKey: 'TI' }]),
    names: jest.fn(),
  };
  const audit: jest.Mocked<AuditTrail> = { record: jest.fn().mockResolvedValue(undefined) };
  const outbox: jest.Mocked<Outbox> = { add: jest.fn().mockResolvedValue(undefined) };
  const metadata: jest.Mocked<RequestMetadata> = { ipAddress: jest.fn().mockReturnValue('10.0.0.1') };
  const clock: jest.Mocked<Clock> = { now: jest.fn().mockReturnValue(NOW) };
  const publisher = new RequestEventPublisher(audit, outbox, metadata);
  const useCase = new DecideApprovalStepUseCase(repository, referenceData, publisher, clock);
  return { useCase, repository, audit, outbox };
}

describe('DecideApprovalStepUseCase', () => {
  it('deve aprovar na Controladoria, persistir e publicar auditoria e e-mail', async () => {
    // Arrange
    const request = loadedRequest();
    const { useCase, repository, audit, outbox } = setup(request);

    // Act
    await useCase.execute(REQUEST_ID, { areaId: CONTROLADORIA, decision: 'APPROVE', comment: ' ok ' }, controller());

    // Assert
    expect(request.status).toBe('PENDING_AREAS');
    expect(repository.save).toHaveBeenCalledWith(request, NOW);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'investment-request.controladoria-approved', comment: 'ok', ipAddress: '10.0.0.1' }),
    );
    expect(outbox.add).toHaveBeenCalledWith({
      type: 'investment-request.controladoria-approved',
      payload: expect.objectContaining({ requestId: REQUEST_ID, nextAreaIds: ['area-ti'] }),
    });
  });

  it('deve retornar não encontrado quando a solicitação não existe', async () => {
    const { useCase } = setup(null);

    await expect(
      useCase.execute(REQUEST_ID, { areaId: CONTROLADORIA, decision: 'APPROVE', comment: null }, controller()),
    ).rejects.toBeInstanceOf(ResourceNotFoundError);
  });

  it('não deve persistir nada quando o solicitante tenta aprovar a própria solicitação', async () => {
    const { useCase, repository, outbox } = setup(loadedRequest('user-controller'));

    await expect(
      useCase.execute(REQUEST_ID, { areaId: CONTROLADORIA, decision: 'APPROVE', comment: null }, controller()),
    ).rejects.toBeInstanceOf(SelfApprovalError);
    expect(repository.save).not.toHaveBeenCalled();
    expect(outbox.add).not.toHaveBeenCalled();
  });
});

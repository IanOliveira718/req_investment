import { VALIDATION_LABELS, ValidationKey } from '@reqinv/contracts';
import { AccessDeniedError } from '../../../shared/domain/domain-error';
import {
  InvalidStatusTransitionError,
  MissingValidatorAreaError,
  NotAnApproverError,
  SelfApprovalError,
} from './investment-request.errors';
import { DetailChange, diffDetails, InvestmentDetails } from './investment-details';

export type InvestmentRequestStatus =
  | 'PENDING_CONTROLADORIA'
  | 'PENDING_AREAS'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELED';
export type ApprovalStage = 'CONTROLADORIA' | 'AREA';
export type ApprovalStepStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELED';
export type Decision = 'APPROVE' | 'REJECT';

export interface ApprovalStepState {
  areaId: string;
  stage: ApprovalStage;
  status: ApprovalStepStatus;
  decidedById: string | null;
  decidedAt: Date | null;
  comment: string | null;
}

export interface InvestmentRequestState {
  id: string | null;
  seq: number | null;
  status: InvestmentRequestStatus;
  requesterId: string;
  details: InvestmentDetails;
  steps: ApprovalStepState[];
  decidedAt: Date | null;
  createdAt: Date | null;
  /** Versão lida do banco (controle de concorrência otimista). */
  version: Date | null;
}

/** Quem age sobre a solicitação. Dados vêm da sessão. */
export interface Actor {
  userId: string;
  areaIds: readonly string[];
}

/** Área validadora ativa e apta a aprovar (com ao menos um responsável). */
export interface ValidatorArea {
  areaId: string;
  validationKey: ValidationKey;
}

export type InvestmentRequestEvent =
  | { type: 'created' }
  | { type: 'updated'; changes: DetailChange[] }
  | { type: 'controladoria-approved'; comment: string | null; nextAreaIds: string[] }
  | { type: 'area-approved'; areaId: string; comment: string | null }
  | { type: 'rejected'; areaId: string; stage: ApprovalStage; comment: string | null }
  | { type: 'approved' }
  | { type: 'canceled'; comment: string | null };

/**
 * Aggregate da solicitação de investimento.
 * Fluxo: Controladoria (edita/aprova/rejeita) → áreas validadoras em paralelo → Aprovada.
 * Qualquer rejeição encerra definitivamente. Solicitante cancela enquanto está na Controladoria.
 */
export class InvestmentRequest {
  private events: InvestmentRequestEvent[] = [];

  private constructor(private state: InvestmentRequestState) {}

  static submit(input: {
    requesterId: string;
    details: InvestmentDetails;
    controladoriaAreaId: string;
  }): InvestmentRequest {
    const request = new InvestmentRequest({
      id: null,
      seq: null,
      status: 'PENDING_CONTROLADORIA',
      requesterId: input.requesterId,
      details: input.details,
      steps: [
        {
          areaId: input.controladoriaAreaId,
          stage: 'CONTROLADORIA',
          status: 'PENDING',
          decidedById: null,
          decidedAt: null,
          comment: null,
        },
      ],
      decidedAt: null,
      createdAt: null,
      version: null,
    });
    request.events.push({ type: 'created' });
    return request;
  }

  static restore(state: InvestmentRequestState): InvestmentRequest {
    return new InvestmentRequest({ ...state, steps: state.steps.map((step) => ({ ...step })) });
  }

  get id(): string | null {
    return this.state.id;
  }
  get status(): InvestmentRequestStatus {
    return this.state.status;
  }
  get requesterId(): string {
    return this.state.requesterId;
  }
  get details(): InvestmentDetails {
    return this.state.details;
  }

  snapshot(): Readonly<InvestmentRequestState> {
    return { ...this.state, steps: this.state.steps.map((step) => ({ ...step })) };
  }

  pullEvents(): InvestmentRequestEvent[] {
    const pending = this.events;
    this.events = [];
    return pending;
  }

  /** Somente a Controladoria altera os dados, e só enquanto a solicitação está com ela. */
  updateDetails(actor: Actor, details: InvestmentDetails): DetailChange[] {
    this.assertStatus('PENDING_CONTROLADORIA');
    const controladoriaStep = this.pendingStepOf('CONTROLADORIA');
    if (!actor.areaIds.includes(controladoriaStep.areaId)) {
      throw new AccessDeniedError('Somente a Controladoria pode alterar a solicitação');
    }
    const changes = diffDetails(this.state.details, details);
    if (changes.length === 0) {
      return [];
    }
    this.state.details = details;
    this.events.push({ type: 'updated', changes });
    return changes;
  }

  decide(input: {
    actor: Actor;
    areaId: string;
    decision: Decision;
    comment: string | null;
    now: Date;
    validatorAreas: readonly ValidatorArea[];
  }): void {
    const step = this.state.steps.find((candidate) => candidate.areaId === input.areaId);
    if (!step || step.status !== 'PENDING') {
      throw new InvalidStatusTransitionError();
    }
    if (!input.actor.areaIds.includes(step.areaId)) {
      throw new NotAnApproverError();
    }
    if (input.actor.userId === this.state.requesterId) {
      throw new SelfApprovalError();
    }
    this.assertStatus(step.stage === 'CONTROLADORIA' ? 'PENDING_CONTROLADORIA' : 'PENDING_AREAS');

    if (input.decision === 'REJECT') {
      this.reject(step, input.actor.userId, input.comment, input.now);
      return;
    }
    this.markStep(step, 'APPROVED', input.actor.userId, input.comment, input.now);
    if (step.stage === 'CONTROLADORIA') {
      this.forwardToValidatorAreas(input.comment, input.validatorAreas, input.now);
      return;
    }
    this.events.push({ type: 'area-approved', areaId: step.areaId, comment: input.comment });
    const isFullyApproved = this.state.steps
      .filter((candidate) => candidate.stage === 'AREA')
      .every((candidate) => candidate.status === 'APPROVED');
    if (isFullyApproved) {
      this.finish('APPROVED', input.now);
      this.events.push({ type: 'approved' });
    }
  }

  cancel(actor: Actor, comment: string | null, now: Date): void {
    if (actor.userId !== this.state.requesterId) {
      throw new AccessDeniedError('Somente o solicitante pode cancelar a solicitação');
    }
    this.assertStatus(
      'PENDING_CONTROLADORIA',
      'A solicitação só pode ser cancelada enquanto está em análise na Controladoria',
    );
    for (const step of this.state.steps) {
      if (step.status === 'PENDING') {
        this.markStep(step, 'CANCELED', null, null, now);
      }
    }
    this.finish('CANCELED', now);
    this.events.push({ type: 'canceled', comment });
  }

  private forwardToValidatorAreas(
    comment: string | null,
    validatorAreas: readonly ValidatorArea[],
    now: Date,
  ): void {
    const nextAreaIds: string[] = [];
    for (const key of this.state.details.requiredValidations) {
      const validator = validatorAreas.find((area) => area.validationKey === key);
      if (!validator) {
        throw new MissingValidatorAreaError(VALIDATION_LABELS[key]);
      }
      if (!nextAreaIds.includes(validator.areaId)) {
        nextAreaIds.push(validator.areaId);
      }
    }
    // Remove etapas de área de uma rodada anterior (não deveria existir, mas mantém o estado consistente).
    this.state.steps = this.state.steps.filter((step) => step.stage === 'CONTROLADORIA');
    for (const areaId of nextAreaIds) {
      this.state.steps.push({
        areaId,
        stage: 'AREA',
        status: 'PENDING',
        decidedById: null,
        decidedAt: null,
        comment: null,
      });
    }
    this.events.push({ type: 'controladoria-approved', comment, nextAreaIds });
    if (nextAreaIds.length === 0) {
      this.finish('APPROVED', now);
      this.events.push({ type: 'approved' });
      return;
    }
    this.state.status = 'PENDING_AREAS';
  }

  private reject(step: ApprovalStepState, userId: string, comment: string | null, now: Date): void {
    this.markStep(step, 'REJECTED', userId, comment, now);
    for (const other of this.state.steps) {
      if (other.status === 'PENDING') {
        this.markStep(other, 'CANCELED', null, null, now);
      }
    }
    this.finish('REJECTED', now);
    this.events.push({ type: 'rejected', areaId: step.areaId, stage: step.stage, comment });
  }

  private markStep(
    step: ApprovalStepState,
    status: ApprovalStepStatus,
    userId: string | null,
    comment: string | null,
    now: Date,
  ): void {
    step.status = status;
    step.decidedById = userId;
    step.decidedAt = now;
    step.comment = comment;
  }

  private finish(status: 'APPROVED' | 'REJECTED' | 'CANCELED', now: Date): void {
    this.state.status = status;
    this.state.decidedAt = now;
  }

  private pendingStepOf(stage: ApprovalStage): ApprovalStepState {
    const step = this.state.steps.find((candidate) => candidate.stage === stage && candidate.status === 'PENDING');
    if (!step) {
      throw new InvalidStatusTransitionError();
    }
    return step;
  }

  private assertStatus(expected: InvestmentRequestStatus, message?: string): void {
    if (this.state.status !== expected) {
      throw new InvalidStatusTransitionError(message);
    }
  }
}

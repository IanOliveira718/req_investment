import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  APPROVAL_STEP_STATUS_LABELS,
  ApprovalStepStatus,
  INVESTMENT_REQUEST_STATUS_LABELS,
  InvestmentRequestStatus,
} from '@reqinv/contracts';

/** Badge de status da solicitação (`kind="request"`) ou de uma etapa de aprovação (`kind="step"`). */
@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="'badge badge--' + status()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<InvestmentRequestStatus | ApprovalStepStatus>();
  readonly kind = input<'request' | 'step'>('request');

  protected readonly label = computed(() =>
    this.kind() === 'step'
      ? APPROVAL_STEP_STATUS_LABELS[this.status() as ApprovalStepStatus]
      : INVESTMENT_REQUEST_STATUS_LABELS[this.status() as InvestmentRequestStatus],
  );
}

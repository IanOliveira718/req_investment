import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  APPROVAL_STEP_STATUS_LABELS,
  ApprovalStepStatus,
  EXPENSE_FISCAL_STATUS_LABELS,
  ExpenseFiscalStatus,
  INVESTMENT_REQUEST_STATUS_LABELS,
  InvestmentRequestStatus,
  SCHEDULED_MESSAGE_STATUS_LABELS,
  ScheduledMessageStatus,
  TOPUP_STATUS_LABELS,
  TopupStatus,
} from '@reqinv/contracts';

type BadgeKind = 'request' | 'step' | 'topup' | 'fiscal' | 'message';
const LABELS_BY_KIND: Record<BadgeKind, Record<string, string>> = {
  request: INVESTMENT_REQUEST_STATUS_LABELS,
  step: APPROVAL_STEP_STATUS_LABELS,
  topup: TOPUP_STATUS_LABELS,
  fiscal: EXPENSE_FISCAL_STATUS_LABELS,
  message: SCHEDULED_MESSAGE_STATUS_LABELS,
};

/**
 * Badge de status: solicitação de investimento (`request`), etapa de aprovação (`step`),
 * recarga de cartão (`topup`), nota na análise fiscal (`fiscal`) ou mensagem agendada (`message`).
 */
@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="'badge badge--' + status()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<
    InvestmentRequestStatus | ApprovalStepStatus | TopupStatus | ExpenseFiscalStatus | ScheduledMessageStatus
  >();
  readonly kind = input<BadgeKind>('request');

  protected readonly label = computed(() => LABELS_BY_KIND[this.kind()][this.status()] ?? this.status());
}

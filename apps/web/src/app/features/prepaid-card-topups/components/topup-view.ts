import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  EXPENSE_DOCUMENT_TYPE_LABELS,
  FISCAL_REJECTION_REASON_LABELS,
  SUPPLIER_REGISTRATION_LABELS,
  type TopupDraftExpenseDto,
  type TopupDto,
} from '@reqinv/contracts';
import { formatCpfOrCnpj } from '@reqinv/br-utils';
import { AttachmentPicker } from '../../../shared/components/attachment-picker';
import { StatusBadge } from '../../../shared/components/status-badge';
import { BrlPipe, CalendarDatePipe } from '../../../shared/pipes';

/** Visualização da solicitação (todas as etapas): dados, anexos e situação de cada nota. */
@Component({
  selector: 'app-topup-view',
  imports: [AttachmentPicker, StatusBadge, BrlPipe, CalendarDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="view-card">
      <h2 id="view-card">Cartão, portador e período</h2>
      <dl class="definition-list">
        <div><dt>Operadora / cartão</dt><dd>{{ topup().cardIssuer ?? '—' }} · final {{ topup().cardLastDigits ?? '—' }}</dd></div>
        <div><dt>Portador</dt><dd>{{ topup().holderName ?? '—' }}</dd></div>
        <div><dt>E-mail do portador</dt><dd>{{ topup().holderEmail ?? '—' }}</dd></div>
        <div><dt>Período</dt><dd>{{ topup().periodStart | calendarDate }} a {{ topup().periodEnd | calendarDate }}</dd></div>
        <div><dt>Valor solicitado</dt><dd>{{ topup().requestedAmount | brl }}</dd></div>
        <div><dt>Total das despesas</dt><dd>{{ topup().expensesTotal | brl }}</dd></div>
        @if (topup().requestedAmountJustification) {
          <div class="full"><dt>Justificativa do valor</dt><dd>{{ topup().requestedAmountJustification }}</dd></div>
        }
        @if (topup().observations) {
          <div class="full"><dt>Observações</dt><dd>{{ topup().observations }}</dd></div>
        }
      </dl>
    </section>

    <section class="card" aria-labelledby="view-attachments">
      <h2 id="view-attachments">Anexos</h2>
      <div class="form-grid">
        <div class="field col-4">
          <span class="field__label">Print do saldo</span>
          <app-attachment-picker kind="SALDO_CARTAO" [readonly]="true" [attachments]="balanceList()" />
        </div>
        <div class="field col-4">
          <span class="field__label">Prints do extrato</span>
          <app-attachment-picker kind="EXTRATO" [readonly]="true" [attachments]="topup().statementAttachments" />
        </div>
        <div class="field col-4">
          <span class="field__label">Comprovantes da recarga</span>
          <app-attachment-picker kind="COMPROVANTE_RECARGA" [readonly]="true" [attachments]="topup().receiptAttachments" />
        </div>
      </div>
    </section>

    <section class="card" aria-labelledby="view-expenses">
      <h2 id="view-expenses">Despesas ({{ topup().expenses.length }})</h2>
      <div class="table-wrapper">
        <table class="table table--stack">
          <caption class="visually-hidden">Despesas da solicitação</caption>
          <thead>
            <tr>
              <th scope="col">Data emissão NF</th>
              <th scope="col">NF</th>
              <th scope="col">Portador</th>
              <th scope="col" class="text-right">Valor</th>
              <th scope="col">Fornecedor</th>
              <th scope="col">Observação</th>
              <th scope="col">Centro de custo</th>
              <th scope="col">Documento</th>
              <th scope="col">Categoria / descrição</th>
              <th scope="col">Conta contábil</th>
              <th scope="col">Fiscal</th>
              <th scope="col">NF (arquivo)</th>
            </tr>
          </thead>
          <tbody>
            @for (expense of topup().expenses; track expense.id) {
              <tr>
                <td data-label="Data emissão NF" class="nowrap">{{ expense.issueDate | calendarDate }}</td>
                <td data-label="NF" class="nowrap">{{ nf(expense) }}</td>
                <td data-label="Portador">{{ expense.holderName ?? '—' }}</td>
                <td data-label="Valor" class="text-right nowrap">{{ expense.amount | brl }}</td>
                <td data-label="Fornecedor">{{ expense.supplierName ?? '—' }}</td>
                <td data-label="Observação">{{ expense.observation ?? '—' }}</td>
                <td data-label="Centro de custo">{{ expense.costCenter ? expense.costCenter.code + ' — ' + expense.costCenter.name : '—' }}</td>
                <td data-label="Documento">
                  {{ expense.documentType ? documentTypeLabels[expense.documentType] : '—' }}<br />
                  <span class="text-muted">{{ document(expense) }}</span>
                  @if (expense.accessKey) {
                    <br /><span class="text-muted access-key">{{ expense.accessKey }}</span>
                  }
                </td>
                <td data-label="Categoria">{{ expense.category ?? '—' }}<br /><span class="text-muted">{{ expense.description ?? '' }}</span></td>
                <td data-label="Conta contábil">{{ expense.accountingAccount ?? '—' }}</td>
                <td data-label="Fiscal">
                  <app-status-badge [status]="expense.fiscalStatus" kind="fiscal" />
                  @if (expense.fiscalStatus === 'REJECTED' && expense.rejectionReason) {
                    <br /><span class="text-muted">{{ rejectionLabels[expense.rejectionReason] }}{{ expense.rejectionDetail ? ': ' + expense.rejectionDetail : '' }}</span>
                  }
                  @if (expense.protheusSupplierCode) {
                    <br /><span class="text-muted">{{ expense.supplierRegistration ? registrationLabels[expense.supplierRegistration] : '' }} · {{ expense.protheusSupplierCode }}/{{ expense.protheusSupplierStore }}</span>
                  }
                  @if (expense.duplicates.length > 0) {
                    <br /><span class="duplicate">Possível duplicidade: {{ duplicateCodes(expense) }}</span>
                  }
                </td>
                <td data-label="NF (arquivo)">
                  <app-attachment-picker kind="NOTA_FISCAL" [readonly]="true" [compact]="true" [attachments]="expense.attachment ? [expense.attachment] : []" />
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    @if (topup().accountingDocument) {
      <section class="card" aria-labelledby="view-accounting">
        <h2 id="view-accounting">Lançamento contábil</h2>
        <dl class="definition-list">
          <div><dt>Documento / lote Protheus</dt><dd>{{ topup().accountingDocument }}</dd></div>
          <div><dt>Data do lançamento</dt><dd>{{ topup().accountingDate | calendarDate }}</dd></div>
          @if (topup().accountingNotes) {
            <div class="full"><dt>Observações do Contábil</dt><dd>{{ topup().accountingNotes }}</dd></div>
          }
        </dl>
      </section>
    }

    @if (topup().toppedUpAmount) {
      <section class="card" aria-labelledby="view-topup">
        <h2 id="view-topup">Recarga</h2>
        <dl class="definition-list">
          <div><dt>Valor recarregado</dt><dd>{{ topup().toppedUpAmount | brl }}</dd></div>
          <div><dt>Data da recarga</dt><dd>{{ topup().toppedUpAt | calendarDate }}</dd></div>
          @if (topup().topupJustification) {
            <div class="full"><dt>Justificativa</dt><dd>{{ topup().topupJustification }}</dd></div>
          }
        </dl>
      </section>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 20px; }
    .definition-list .full { grid-column: 1 / -1; }
    .access-key { font-family: monospace; font-size: 0.75rem; word-break: break-all; }
    .duplicate { color: var(--color-warning); font-size: 0.85rem; }
  `,
})
export class TopupView {
  readonly topup = input.required<TopupDto>();

  protected readonly documentTypeLabels = EXPENSE_DOCUMENT_TYPE_LABELS;
  protected readonly rejectionLabels = FISCAL_REJECTION_REASON_LABELS;
  protected readonly registrationLabels = SUPPLIER_REGISTRATION_LABELS;
  protected readonly balanceList = computed(() => {
    const balance = this.topup().balanceAttachment;
    return balance ? [balance] : [];
  });

  protected duplicateCodes(expense: TopupDraftExpenseDto): string {
    return expense.duplicates.map((match) => match.code).join(', ');
  }

  protected nf(expense: TopupDraftExpenseDto): string {
    return expense.nfNumber ? `${expense.nfNumber}${expense.nfSeries ? `-${expense.nfSeries}` : ''}` : '—';
  }

  protected document(expense: TopupDraftExpenseDto): string {
    return expense.supplierDocument ? formatCpfOrCnpj(expense.supplierDocument) : '—';
  }
}

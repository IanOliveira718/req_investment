import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  InvestmentRequestDto,
  VALIDATION_FIELD_TO_KEY,
  VALIDATION_LABELS,
  ValidationField,
} from '@reqinv/contracts';
import { BrlPipe, CalendarDatePipe } from '../../../shared/pipes';

const VALIDATION_FIELDS = Object.keys(VALIDATION_FIELD_TO_KEY) as ValidationField[];

/** Leitura completa da solicitação, na mesma hierarquia visual do formulário. */
@Component({
  selector: 'app-request-view',
  imports: [BrlPipe, CalendarDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = request();
    <div class="header-band" role="group" aria-label="Identificação da solicitação">
      <div><span class="field__label">Diretoria</span><div>{{ r.directorate.name }}</div></div>
      <div><span class="field__label">Área</span><div>{{ r.area.name }}</div></div>
      <div><span class="field__label">Centro de Custo</span><div>{{ r.costCenter.code }} — {{ r.costCenter.name }}</div></div>
      <div><span class="field__label">Solicitante</span><div>{{ r.requester.name }}</div></div>
    </div>

    <section class="card" aria-labelledby="view-description">
      <h2 id="view-description">Descrição do Investimento</h2>
      <dl class="definition-list">
        <div><dt>Consta Orçamento 2026?</dt><dd>{{ r.isInBudget2026 ? 'Sim' : 'Não' }}</dd></div>
        <div><dt>Característica do Investimento</dt><dd>{{ r.investmentCharacteristic }}</dd></div>
        <div><dt>Indicadores de Retorno Esperado</dt><dd>{{ r.returnIndicators.join(', ') }}</dd></div>
        <div><dt>Validações necessárias</dt><dd>{{ requiredValidations() || 'Nenhuma' }}</dd></div>
        <div><dt>Projeto Novo?</dt><dd>{{ r.isNewProject ? 'Sim' : 'Não' }}</dd></div>
        <div><dt>Nome do Projeto</dt><dd>{{ r.projectName ?? '—' }}</dd></div>
        <div><dt>Item Contábil</dt><dd>{{ r.accountingItem }}</dd></div>
        <div><dt>Descrição do Bem</dt><dd>{{ r.assetDescription }}</dd></div>
      </dl>
    </section>

    @if (r.isInBudget2026) {
      <section class="card" aria-labelledby="view-order">
        <h2 id="view-order">Pedido Orçamentário</h2>
        <div class="table-wrapper">
          <table class="table table--stack">
            <thead><tr><th scope="col">#</th><th scope="col">Descrição do pedido</th><th scope="col">Detalhamento</th></tr></thead>
            <tbody>
              @for (order of r.orders; track $index) {
                <tr>
                  <td data-label="#">{{ $index + 1 }}</td>
                  <td data-label="Descrição">{{ order.description }}</td>
                  <td data-label="Detalhamento" class="pre">{{ order.detail }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <dl class="definition-list spaced">
          <div><dt>Estimativa de Gasto Orçamentário</dt><dd>{{ r.budgetedSpendEstimate | brl }}</dd></div>
          <div><dt>Estimativa de Gasto Atual</dt><dd>{{ r.currentSpendEstimate | brl }}</dd></div>
          <div class="wide"><dt>Observações</dt><dd>{{ r.observations ?? '—' }}</dd></div>
        </dl>
      </section>
    } @else {
      <section class="card" aria-labelledby="view-characterization">
        <h2 id="view-characterization">Caracterização do Investimento</h2>
        <div class="table-wrapper">
          <table class="table table--stack">
            <thead><tr><th scope="col" class="text-right">Quantidade</th><th scope="col">Descrição do item</th></tr></thead>
            <tbody>
              @for (item of r.items; track $index) {
                <tr><td data-label="Quantidade" class="text-right">{{ item.quantity }}</td><td data-label="Descrição">{{ item.description }}</td></tr>
              }
            </tbody>
          </table>
        </div>
        <dl class="definition-list spaced">
          <div><dt>Estimativa Fim Projeto</dt><dd>{{ r.projectEndEstimate | calendarDate }}</dd></div>
          <div><dt>Estimativa de Gasto</dt><dd>{{ r.spendEstimate | brl }}</dd></div>
          <div class="wide"><dt>Justificativa</dt><dd>{{ r.justification }}</dd></div>
        </dl>
      </section>
    }
  `,
  styles: `
    .spaced { margin-top: 16px; }
    .wide { grid-column: 1 / -1; }
    .pre { white-space: pre-wrap; }
  `,
})
export class RequestView {
  readonly request = input.required<InvestmentRequestDto>();

  protected readonly requiredValidations = computed(() => {
    const validations = this.request().validations;
    return VALIDATION_FIELDS.filter((field) => validations[field])
      .map((field) => VALIDATION_LABELS[VALIDATION_FIELD_TO_KEY[field]])
      .join(', ');
  });
}

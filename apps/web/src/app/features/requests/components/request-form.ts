import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { form, FormField, submit, validateStandardSchema } from '@angular/forms/signals';
import { Money } from '@reqinv/br-utils';
import {
  FormOptionsResponse,
  investmentRequestFormSchema,
  investmentRequestPayloadSchema,
  InvestmentRequestPayload,
  VALIDATION_FIELD_TO_KEY,
  VALIDATION_LABELS,
  ValidationField,
} from '@reqinv/contracts';
import { CheckboxGroup } from '../../../shared/components/checkbox-group';
import { CurrencyInput } from '../../../shared/components/currency-input';
import { FieldError } from '../../../shared/components/field-error';
import { applyContractLimits } from '../../../shared/forms/contract-limits';
import { FormFieldShell } from '../../../shared/forms/form-field';
import { YesNo } from '../../../shared/components/yes-no';
import { BrlPipe } from '../../../shared/pipes';
import {
  emptyItem,
  emptyOrder,
  MAX_LINES,
  RequestFormModel,
  toPayload,
} from './request-form.model';

const VALIDATION_FIELDS = Object.keys(VALIDATION_FIELD_TO_KEY) as ValidationField[];

/** Rótulos para o resumo de erros (a mensagem sozinha pode ser ambígua, ex.: "Selecione Sim ou Não"). */
const FIELD_LABELS: Record<string, string> = {
  directorateId: 'Diretoria',
  areaId: 'Área',
  costCenterId: 'Centro de Custo',
  isInBudget2026: 'Consta Orçamento 2026?',
  investmentCharacteristic: 'Característica do Investimento',
  returnIndicators: 'Indicadores de Retorno Esperado',
  isNewProject: 'Projeto Novo?',
  projectName: 'Nome do Projeto',
  accountingItem: 'Item Contábil',
  assetDescription: 'Descrição do Bem',
  items: 'Itens',
  projectEndEstimate: 'Estimativa Fim Projeto',
  spendEstimate: 'Estimativa de Gasto',
  justification: 'Justificativa',
  orders: 'Pedidos',
  observations: 'Observações',
  budgetedSpendEstimate: 'Estimativa de Gasto Orçamentário',
  currentSpendEstimate: 'Estimativa de Gasto Atual',
  ...Object.fromEntries(
    VALIDATION_FIELDS.map((field) => [`validations.${field}`, `Necessita validação ${VALIDATION_LABELS[VALIDATION_FIELD_TO_KEY[field]]}?`]),
  ),
};

/**
 * Formulário de solicitação (criação e edição pela Controladoria).
 * "Consta Orçamento 2026?" alterna, sem recarregar, entre caracterização do investimento (NÃO)
 * e pedido orçamentário (SIM). Validação com o mesmo schema Zod do backend.
 */
@Component({
  selector: 'app-request-form',
  imports: [FormField, FormFieldShell, FieldError, YesNo, CheckboxGroup, CurrencyInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './request-form.html',
  styleUrl: './request-form.scss',
})
export class RequestForm {
  readonly options = input.required<FormOptionsResponse>();
  readonly initialValue = input.required<RequestFormModel>();
  readonly requesterName = input.required<string>();
  readonly submitLabel = input('Enviar solicitação');
  readonly isSubmitting = input(false);
  readonly submitted = output<InvestmentRequestPayload>();
  readonly canceled = output<void>();

  protected readonly maxLines = MAX_LINES;
  protected readonly validationFields = VALIDATION_FIELDS;
  protected readonly validationLabels = VALIDATION_LABELS;
  protected readonly fieldToKey = VALIDATION_FIELD_TO_KEY;
  private readonly brl = new BrlPipe();
  protected readonly model = linkedSignal(() => structuredClone(this.initialValue()));
  protected readonly requestForm = form(this.model, (path) => {
    validateStandardSchema(
      path,
      ({ value }) => investmentRequestFormSchema(value().isInBudget2026),
    );
    applyContractLimits(path, investmentRequestPayloadSchema);
  });
  protected readonly showErrorSummary = signal(false);

  protected readonly filteredAreas = computed(() => {
    const directorateId = this.model().directorateId;
    return this.options().areas.filter((area) => !area.directorateId || area.directorateId === directorateId);
  });
  protected readonly filteredCostCenters = computed(() => {
    const areaId = this.model().areaId;
    return this.options().costCenters.filter((costCenter) => costCenter.areaId === areaId);
  });

  /** Prévia do fluxo: Controladoria → áreas marcadas "Sim" (com alerta se não houver área configurada). */
  protected readonly expectedFlow = computed(() => {
    const validations = this.model().validations;
    return VALIDATION_FIELDS.filter((field) => validations[field] === true).map((field) => {
      const key = VALIDATION_FIELD_TO_KEY[field];
      const area = this.options().areas.find((candidate) => candidate.validationKey === key);
      return { label: VALIDATION_LABELS[key], areaName: area?.name ?? null };
    });
  });

  protected readonly budgetDifference = computed(() => {
    const { budgetedSpendEstimate, currentSpendEstimate } = this.model();
    if (!Money.isValidDecimalString(budgetedSpendEstimate) || !Money.isValidDecimalString(currentSpendEstimate)) {
      return null;
    }
    const budgeted = Money.fromDecimalString(budgetedSpendEstimate);
    const current = Money.fromDecimalString(currentSpendEstimate);
    return {
      amount: current.subtract(budgeted).toDecimalString(),
      percent: current.percentageChangeFrom(budgeted),
      isOverBudget: current.subtract(budgeted).isPositive(),
    };
  });

  /** "Diferença: R$ 1.000,00 (10%)" exibida abaixo da estimativa atual. */
  protected readonly budgetDifferenceText = computed(() => {
    const difference = this.budgetDifference();
    if (!difference) {
      return '';
    }
    const percent = difference.percent !== null ? ` (${difference.percent}%)` : '';
    return `Diferença: ${this.brl.transform(difference.amount)}${percent}`;
  });

  constructor() {
    // Cascata do cabeçalho: limpa seleções que deixaram de ser válidas.
    effect(() => {
      const { areaId, costCenterId } = this.model();
      if (areaId && !this.filteredAreas().some((area) => area.id === areaId)) {
        this.model.update((current) => ({ ...current, areaId: '', costCenterId: '' }));
        return;
      }
      if (costCenterId && !this.filteredCostCenters().some((costCenter) => costCenter.id === costCenterId)) {
        this.model.update((current) => ({ ...current, costCenterId: '' }));
      }
    });
  }

  protected addItem(): void {
    this.model.update((current) =>
      current.items.length >= MAX_LINES ? current : { ...current, items: [...current.items, emptyItem()] },
    );
  }

  protected removeItem(index: number): void {
    this.model.update((current) => ({ ...current, items: current.items.filter((_, position) => position !== index) }));
  }

  protected addOrder(): void {
    this.model.update((current) =>
      current.orders.length >= MAX_LINES ? current : { ...current, orders: [...current.orders, emptyOrder()] },
    );
  }

  protected removeOrder(index: number): void {
    this.model.update((current) => ({ ...current, orders: current.orders.filter((_, position) => position !== index) }));
  }

  /** "items.1.description" → "Itens (linha 2)". */
  protected errorLabel(error: { fieldTree: () => { name(): string } }): string {
    // O nome inclui o prefixo do formulário raiz (ex.: "ng.form0.items.1.description").
    const rootPrefix = `${this.requestForm().name()}.`;
    const path = error.fieldTree().name().replace(rootPrefix, '').split('.').filter((part) => part !== '');
    const lineIndex = path.findIndex((part) => /^d+$/.test(part));
    if (lineIndex > 0) {
      return `${FIELD_LABELS[path[0]] ?? path[0]} (linha ${Number(path[lineIndex]) + 1})`;
    }
    return FIELD_LABELS[path.join('.')] ?? '';
  }

  protected focusError(event: Event, error: { fieldTree: () => { focusBoundControl(): void } }): void {
    event.preventDefault();
    error.fieldTree().focusBoundControl();
  }

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    const isValid = await submit(this.requestForm, async () => {
      this.submitted.emit(toPayload(this.model()));
      return undefined;
    });
    this.showErrorSummary.set(!isValid);
    if (!isValid) {
      this.requestForm().errorSummary()[0]?.fieldTree().focusBoundControl();
    }
  }
}

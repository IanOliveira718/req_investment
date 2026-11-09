import { Injectable } from '@nestjs/common';
import { BusinessRuleViolationError } from '../../../shared/domain/domain-error';
import type { InvestmentDetails } from '../domain/investment-details';
import { ReferenceData } from '../domain/investment-request.ports';

/** Confere se cabeçalho e opções selecionadas existem e estão ativos (revalidação no backend). */
@Injectable()
export class ReferenceValidator {
  constructor(private readonly referenceData: ReferenceData) {}

  async assertValid(details: InvestmentDetails): Promise<void> {
    const headerError = await this.referenceData.validateHeader({
      directorateId: details.directorateId,
      areaId: details.areaId,
      costCenterId: details.costCenterId,
    });
    if (headerError) {
      throw new BusinessRuleViolationError('invalid-header', headerError);
    }
    const [characteristics, indicators, assets, orderDescriptions] = await Promise.all([
      this.referenceData.activeLookupLabels('INVESTMENT_CHARACTERISTIC'),
      this.referenceData.activeLookupLabels('RETURN_INDICATOR'),
      this.referenceData.activeLookupLabels('ASSET_DESCRIPTION'),
      this.referenceData.activeLookupLabels('ORDER_DESCRIPTION'),
    ]);
    this.assertOption(characteristics.has(details.investmentCharacteristic), 'Característica do investimento');
    this.assertOption(
      details.returnIndicators.every((indicator) => indicators.has(indicator)),
      'Indicador de retorno',
    );
    this.assertOption(assets.has(details.assetDescription), 'Descrição do bem');
    this.assertOption(
      details.orders.every((order) => orderDescriptions.has(order.description)),
      'Descrição do pedido',
    );
  }

  private assertOption(isValid: boolean, label: string): void {
    if (!isValid) {
      throw new BusinessRuleViolationError('invalid-option', `${label}: opção inválida ou inativa`);
    }
  }
}

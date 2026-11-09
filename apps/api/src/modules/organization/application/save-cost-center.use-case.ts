import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { UpsertCostCenterRequest } from '@reqinv/contracts';
import { formatActive, onlyChanged } from '../../../shared/application/field-changes';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { BusinessRuleViolationError, ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { OrganizationRepository } from '../domain/organization.ports';

@Injectable()
export class SaveCostCenterUseCase {
  constructor(
    private readonly repository: OrganizationRepository,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  @Transactional()
  async execute(
    costCenterId: string | null,
    input: UpsertCostCenterRequest,
    actorId: string,
  ): Promise<{ id: string }> {
    const current = costCenterId ? await this.repository.findCostCenter(costCenterId) : null;
    if (costCenterId && !current) {
      throw new ResourceNotFoundError('Centro de custo');
    }
    const nextAreaName = await this.repository.areaName(input.areaId);
    if (!nextAreaName) {
      throw new BusinessRuleViolationError('unknown-area', 'Área responsável não encontrada');
    }
    const next = { code: input.code.trim(), name: input.name.trim(), areaId: input.areaId, isActive: input.isActive };
    const id = await this.repository.saveCostCenter(costCenterId, next);
    const changes = onlyChanged([
      { field: 'code', label: 'Código', before: current?.code ?? null, after: next.code },
      { field: 'name', label: 'Nome', before: current?.name ?? null, after: next.name },
      {
        field: 'area',
        label: 'Área responsável',
        before: current ? await this.repository.areaName(current.areaId) : null,
        after: nextAreaName,
      },
      {
        field: 'isActive',
        label: 'Situação',
        before: current ? formatActive(current.isActive) : null,
        after: formatActive(next.isActive),
      },
    ]);
    if (changes.length > 0) {
      await this.audit.record({
        entityType: 'COST_CENTER',
        entityId: id,
        action: current ? 'cost-center.updated' : 'cost-center.created',
        actorId,
        changes,
        ipAddress: this.requestMetadata.ipAddress(),
      });
    }
    return { id };
  }
}

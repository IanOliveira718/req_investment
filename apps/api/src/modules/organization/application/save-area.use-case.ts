import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { UpsertAreaRequest, VALIDATION_LABELS } from '@reqinv/contracts';
import { formatActive, formatList, onlyChanged } from '../../../shared/application/field-changes';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { BusinessRuleViolationError, ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { assertValidAreaChange, AreaState } from '../domain/area';
import { OrganizationRepository } from '../domain/organization.ports';

@Injectable()
export class SaveAreaUseCase {
  constructor(
    private readonly repository: OrganizationRepository,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  @Transactional()
  async execute(areaId: string | null, input: UpsertAreaRequest, actorId: string): Promise<{ id: string }> {
    const current = areaId ? await this.repository.findArea(areaId) : null;
    if (areaId && !current) {
      throw new ResourceNotFoundError('Área');
    }
    const next: AreaState = { ...input, name: input.name.trim(), memberIds: [...new Set(input.memberIds)] };
    assertValidAreaChange(next, {
      isControladoria: current?.isControladoria ?? false,
      isSystemArea: current?.isSystemArea ?? false,
      currentName: current?.name ?? null,
    });
    if (next.directorateId && !(await this.repository.directorateName(next.directorateId))) {
      throw new BusinessRuleViolationError('unknown-directorate', 'Diretoria não encontrada');
    }
    const userNames = await this.repository.userNames([...next.memberIds, ...(current?.memberIds ?? [])]);
    if (next.memberIds.some((id) => !userNames.has(id))) {
      throw new BusinessRuleViolationError('unknown-user', 'Um ou mais responsáveis não existem');
    }
    const id = await this.repository.saveArea(areaId, next);
    const describeMembers = (ids: readonly string[]) => formatList(ids.map((memberId) => userNames.get(memberId) ?? memberId));
    const describeDirectorate = async (directorateId: string | null) =>
      directorateId ? await this.repository.directorateName(directorateId) : null;

    const changes = onlyChanged([
      { field: 'name', label: 'Nome', before: current?.name ?? null, after: next.name },
      {
        field: 'directorate',
        label: 'Diretoria',
        before: await describeDirectorate(current?.directorateId ?? null),
        after: await describeDirectorate(next.directorateId),
      },
      {
        field: 'validationKey',
        label: 'Validação vinculada',
        before: current?.validationKey ? VALIDATION_LABELS[current.validationKey] : null,
        after: next.validationKey ? VALIDATION_LABELS[next.validationKey] : null,
      },
      {
        field: 'members',
        label: 'Responsáveis',
        before: describeMembers(current?.memberIds ?? []),
        after: describeMembers(next.memberIds),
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
        entityType: 'AREA',
        entityId: id,
        action: current ? 'area.updated' : 'area.created',
        actorId,
        changes,
        ipAddress: this.requestMetadata.ipAddress(),
      });
    }
    return { id };
  }
}

import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { LOOKUP_TYPE_LABELS, UpsertLookupOptionRequest } from '@reqinv/contracts';
import { formatActive, onlyChanged } from '../../../shared/application/field-changes';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { BusinessRuleViolationError, ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { OrganizationRepository } from '../domain/organization.ports';

@Injectable()
export class SaveLookupOptionUseCase {
  constructor(
    private readonly repository: OrganizationRepository,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  @Transactional()
  async execute(
    optionId: string | null,
    input: UpsertLookupOptionRequest,
    actorId: string,
  ): Promise<{ id: string }> {
    const current = optionId ? await this.repository.findLookupOption(optionId) : null;
    if (optionId && !current) {
      throw new ResourceNotFoundError('Opção');
    }
    if (current && current.type !== input.type) {
      throw new BusinessRuleViolationError('lookup-type-change', 'O tipo da lista não pode ser alterado');
    }
    const next = { ...input, label: input.label.trim() };
    const id = await this.repository.saveLookupOption(optionId, next);
    const changes = onlyChanged([
      { field: 'type', label: 'Lista', before: current ? LOOKUP_TYPE_LABELS[current.type] : null, after: LOOKUP_TYPE_LABELS[next.type] },
      { field: 'label', label: 'Texto', before: current?.label ?? null, after: next.label },
      { field: 'sortOrder', label: 'Ordem', before: current ? String(current.sortOrder) : null, after: String(next.sortOrder) },
      {
        field: 'isActive',
        label: 'Situação',
        before: current ? formatActive(current.isActive) : null,
        after: formatActive(next.isActive),
      },
    ]);
    if (changes.length > 0) {
      await this.audit.record({
        entityType: 'LOOKUP_OPTION',
        entityId: id,
        action: current ? 'lookup-option.updated' : 'lookup-option.created',
        actorId,
        changes,
        ipAddress: this.requestMetadata.ipAddress(),
      });
    }
    return { id };
  }
}

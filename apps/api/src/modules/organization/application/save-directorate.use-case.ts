import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { UpsertDirectorateRequest } from '@reqinv/contracts';
import { formatActive, onlyChanged } from '../../../shared/application/field-changes';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { OrganizationRepository } from '../domain/organization.ports';

@Injectable()
export class SaveDirectorateUseCase {
  constructor(
    private readonly repository: OrganizationRepository,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  @Transactional()
  async execute(
    directorateId: string | null,
    input: UpsertDirectorateRequest,
    actorId: string,
  ): Promise<{ id: string }> {
    const current = directorateId ? await this.repository.findDirectorate(directorateId) : null;
    if (directorateId && !current) {
      throw new ResourceNotFoundError('Diretoria');
    }
    const next = { name: input.name.trim(), isActive: input.isActive };
    const id = await this.repository.saveDirectorate(directorateId, next);
    const changes = onlyChanged([
      { field: 'name', label: 'Nome', before: current?.name ?? null, after: next.name },
      {
        field: 'isActive',
        label: 'Situação',
        before: current ? formatActive(current.isActive) : null,
        after: formatActive(next.isActive),
      },
    ]);
    if (changes.length > 0) {
      await this.audit.record({
        entityType: 'DIRECTORATE',
        entityId: id,
        action: current ? 'directorate.updated' : 'directorate.created',
        actorId,
        changes,
        ipAddress: this.requestMetadata.ipAddress(),
      });
    }
    return { id };
  }
}

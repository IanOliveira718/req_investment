import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { UpdateUserRequest } from '@reqinv/contracts';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { Clock } from '../../../shared/domain/clock';
import { BusinessRuleViolationError, ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { AreaDirectory, SessionRepository, UserRepository } from '../domain/identity.ports';
import { USER_ENTITY } from './identity.events';
import { describeUserChanges } from './user-changes';

@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly areas: AreaDirectory,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(userId: string, input: UpdateUserRequest, actorId: string): Promise<void> {
    const now = this.clock.now();
    const user = await this.users.findById(userId);
    if (!user) {
      throw new ResourceNotFoundError('Usuário');
    }
    const before = user.snapshot();
    const requestedAreaIds = [...new Set(input.areaIds)];
    const areaNames = await this.areas.findNames([...requestedAreaIds, ...before.areaIds]);
    if (requestedAreaIds.some((id) => !areaNames.has(id))) {
      throw new BusinessRuleViolationError('unknown-area', 'Uma ou mais áreas selecionadas não existem');
    }
    user.changeAccess(
      {
        name: input.name,
        adminRole: input.adminRole,
        adminRoleExpiresAt: input.adminRoleExpiresAt ? new Date(input.adminRoleExpiresAt) : null,
        isActive: input.isActive,
        areaIds: requestedAreaIds,
      },
      actorId,
      now,
    );
    const changes = describeUserChanges(before, user.snapshot(), areaNames);
    if (changes.length === 0) {
      return;
    }
    await this.users.save(user);
    if (before.isActive && !user.isActive) {
      await this.sessions.revokeAllForUser(user.id, now);
    }
    await this.audit.record({
      entityType: USER_ENTITY,
      entityId: user.id,
      action: 'user.updated',
      actorId,
      changes,
      ipAddress: this.requestMetadata.ipAddress(),
    });
  }
}

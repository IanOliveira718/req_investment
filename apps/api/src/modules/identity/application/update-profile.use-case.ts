import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { AuditTrail, RequestMetadata } from '../../../shared/application/ports';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { UserRepository } from '../domain/identity.ports';
import { USER_ENTITY } from './identity.events';

@Injectable()
export class UpdateProfileUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
  ) {}

  @Transactional()
  async execute(userId: string, input: { name: string }): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new ResourceNotFoundError('Usuário');
    }
    const previousName = user.name;
    user.rename(input.name);
    if (previousName === user.name) {
      return;
    }
    await this.users.save(user);
    await this.audit.record({
      entityType: USER_ENTITY,
      entityId: user.id,
      action: 'user.profile-updated',
      actorId: user.id,
      changes: [{ field: 'name', label: 'Nome', before: previousName, after: user.name }],
      ipAddress: this.requestMetadata.ipAddress(),
    });
  }
}

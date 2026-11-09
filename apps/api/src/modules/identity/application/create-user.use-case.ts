import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateUserRequest } from '@reqinv/contracts';
import { AuditTrail, Outbox, RequestMetadata } from '../../../shared/application/ports';
import { Clock } from '../../../shared/domain/clock';
import { BusinessRuleViolationError } from '../../../shared/domain/domain-error';
import { EmailAlreadyInUseError } from '../domain/identity.errors';
import { AreaDirectory, UserRepository } from '../domain/identity.ports';
import { User } from '../domain/user';
import { IdentityEvents, USER_ENTITY } from './identity.events';
import { describeUserChanges } from './user-changes';

/** Admin cria o usuário; o acesso é ativado pelo link de convite enviado por e-mail. */
@Injectable()
export class CreateUserUseCase {
  private readonly logger = new Logger(CreateUserUseCase.name);

  constructor(
    private readonly users: UserRepository,
    private readonly areas: AreaDirectory,
    private readonly outbox: Outbox,
    private readonly audit: AuditTrail,
    private readonly requestMetadata: RequestMetadata,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(input: CreateUserRequest, actorId: string): Promise<{ id: string }> {
    const email = User.normalizeEmail(input.email);
    if (await this.users.findByEmail(email)) {
      throw new EmailAlreadyInUseError();
    }
    const expiresAt = input.adminRoleExpiresAt ? new Date(input.adminRoleExpiresAt) : null;
    if (expiresAt && expiresAt.getTime() <= this.clock.now().getTime()) {
      throw new BusinessRuleViolationError('admin-expiry-in-past', 'A data de expiração do acesso deve estar no futuro');
    }
    const areaNames = await this.areas.findNames(input.areaIds);
    if (areaNames.size !== new Set(input.areaIds).size) {
      throw new BusinessRuleViolationError('unknown-area', 'Uma ou mais áreas selecionadas não existem');
    }
    const user = await this.users.create({
      name: input.name.trim(),
      email,
      adminRole: input.adminRole,
      adminRoleExpiresAt: expiresAt,
      areaIds: [...new Set(input.areaIds)],
    });
    // Na criação, "antes" é vazio; a situação (sempre ativo) não é relevante.
    const emptyState = {
      ...user.snapshot(),
      name: '',
      adminRole: 'NONE' as const,
      adminRoleExpiresAt: null,
      areaIds: [],
    };
    await this.audit.record({
      entityType: USER_ENTITY,
      entityId: user.id,
      action: 'user.created',
      actorId,
      changes: describeUserChanges(emptyState, user.snapshot(), areaNames).map((change) => ({
        ...change,
        before: change.before || null,
      })),
      ipAddress: this.requestMetadata.ipAddress(),
    });
    await this.outbox.add({
      type: IdentityEvents.PasswordSetupRequested,
      payload: { userId: user.id, purpose: 'INVITE' },
    });
    this.logger.log({ userId: user.id, actorId }, 'user created');
    return { id: user.id };
  }
}

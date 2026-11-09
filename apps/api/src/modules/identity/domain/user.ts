import type { AdminRole } from '@reqinv/contracts';
import { BusinessRuleViolationError } from '../../../shared/domain/domain-error';

export interface UserProps {
  id: string;
  name: string;
  email: string;
  passwordHash: string | null;
  adminRole: AdminRole;
  adminRoleExpiresAt: Date | null;
  isActive: boolean;
  areaIds: string[];
}

export interface UserAccessChange {
  name: string;
  adminRole: AdminRole;
  adminRoleExpiresAt: Date | null;
  isActive: boolean;
  areaIds: string[];
}

export class User {
  private constructor(private props: UserProps) {}

  static restore(props: UserProps): User {
    return new User({ ...props, areaIds: [...props.areaIds] });
  }

  static normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get email(): string {
    return this.props.email;
  }
  get passwordHash(): string | null {
    return this.props.passwordHash;
  }
  get isActive(): boolean {
    return this.props.isActive;
  }
  get adminRole(): AdminRole {
    return this.props.adminRole;
  }
  get adminRoleExpiresAt(): Date | null {
    return this.props.adminRoleExpiresAt;
  }
  get areaIds(): readonly string[] {
    return this.props.areaIds;
  }

  /** Admin de visualização temporário perde o acesso após a expiração. */
  effectiveAdminRole(now: Date): AdminRole {
    const isExpired =
      this.props.adminRole === 'VIEWER' &&
      this.props.adminRoleExpiresAt !== null &&
      this.props.adminRoleExpiresAt.getTime() <= now.getTime();
    return isExpired ? 'NONE' : this.props.adminRole;
  }

  canAuthenticate(): boolean {
    return this.props.isActive && this.props.passwordHash !== null;
  }

  rename(name: string): void {
    this.props.name = name.trim();
  }

  setPasswordHash(passwordHash: string): void {
    this.props.passwordHash = passwordHash;
  }

  /**
   * Alteração administrativa de acesso.
   * Regras: expiração só para VIEWER e sempre no futuro; um admin não remove o próprio acesso de edição.
   */
  changeAccess(change: UserAccessChange, actorId: string, now: Date): void {
    if (change.adminRole !== 'VIEWER' && change.adminRoleExpiresAt !== null) {
      throw new BusinessRuleViolationError(
        'admin-expiry-not-allowed',
        'Expiração só se aplica ao Admin de visualização',
      );
    }
    if (change.adminRoleExpiresAt && change.adminRoleExpiresAt.getTime() <= now.getTime()) {
      throw new BusinessRuleViolationError(
        'admin-expiry-in-past',
        'A data de expiração do acesso deve estar no futuro',
      );
    }
    const isSelf = actorId === this.props.id;
    if (isSelf && (change.adminRole !== 'EDITOR' || !change.isActive)) {
      throw new BusinessRuleViolationError(
        'self-lockout',
        'Você não pode remover o seu próprio acesso de administrador nem se desativar',
      );
    }
    this.props = {
      ...this.props,
      name: change.name.trim(),
      adminRole: change.adminRole,
      adminRoleExpiresAt: change.adminRoleExpiresAt,
      isActive: change.isActive,
      areaIds: [...new Set(change.areaIds)],
    };
  }

  snapshot(): Readonly<UserProps> {
    return { ...this.props, areaIds: [...this.props.areaIds] };
  }
}

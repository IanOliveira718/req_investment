import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../shared/application/auth-user';

export type AttachmentOwnerAccessChecker = (ownerId: string, user: AuthUser) => Promise<boolean>;

/**
 * Cada módulo dono de anexos (ex.: recarga de cartão) registra quem pode ler os arquivos
 * dos seus registros. Mantém o módulo de anexos genérico e sem depender dos donos.
 */
@Injectable()
export class AttachmentAccessRegistry {
  private readonly checkers = new Map<string, AttachmentOwnerAccessChecker>();

  register(ownerType: string, checker: AttachmentOwnerAccessChecker): void {
    this.checkers.set(ownerType, checker);
  }

  async canRead(ownerType: string, ownerId: string, user: AuthUser): Promise<boolean> {
    const checker = this.checkers.get(ownerType);
    return checker ? checker(ownerId, user) : false;
  }
}

import { Injectable } from '@nestjs/common';
import type { AttachmentKind } from '@reqinv/contracts';
import { Clock } from '../../../shared/domain/clock';
import { InvalidAttachmentError } from '../domain/attachment.errors';
import { AttachmentRepository } from '../domain/attachment.ports';

export interface AttachmentRequirement {
  ids: string[];
  kind: AttachmentKind;
}

/**
 * Vincula anexos a um registro dentro da transação do use case.
 * Só aceita arquivos do próprio usuário ainda sem dono, ou que já pertencem a este registro.
 */
@Injectable()
export class AttachmentLinker {
  constructor(
    private readonly repository: AttachmentRepository,
    private readonly clock: Clock,
  ) {}

  async assertUsable(
    requirements: AttachmentRequirement[],
    context: { actorId: string; ownerType: string; ownerId: string | null },
  ): Promise<void> {
    const ids = [...new Set(requirements.flatMap((requirement) => requirement.ids))];
    if (ids.length === 0) {
      return;
    }
    const found = new Map((await this.repository.findMany(ids)).map((attachment) => [attachment.id, attachment]));
    for (const requirement of requirements) {
      for (const id of requirement.ids) {
        const attachment = found.get(id);
        const isOwnUnlinked = attachment?.ownerId === null && attachment.uploadedById === context.actorId;
        const isAlreadyLinked =
          context.ownerId !== null &&
          attachment?.ownerType === context.ownerType &&
          attachment.ownerId === context.ownerId &&
          attachment.detachedAt === null;
        if (!attachment || !(isOwnUnlinked || isAlreadyLinked)) {
          throw new InvalidAttachmentError('attachment-unavailable', 'Um dos anexos não está disponível. Envie o arquivo novamente.');
        }
        if (attachment.kind !== requirement.kind) {
          throw new InvalidAttachmentError('attachment-kind', 'Um dos anexos foi enviado no campo errado. Envie-o novamente.');
        }
      }
    }
  }

  /** Vincula os anexos atuais e desvincula os que saíram (o arquivo fica guardado para o histórico). */
  async sync(ownerType: string, ownerId: string, currentIds: string[], previousIds: string[]): Promise<void> {
    const current = new Set(currentIds);
    const removed = previousIds.filter((id) => !current.has(id));
    if (currentIds.length > 0) {
      await this.repository.link([...current], ownerType, ownerId);
    }
    if (removed.length > 0) {
      await this.repository.detach(removed, this.clock.now());
    }
  }
}

import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../shared/application/auth-user';
import { ResourceNotFoundError } from '../../../shared/domain/domain-error';
import { AttachmentRepository, FileStorage } from '../domain/attachment.ports';
import { AttachmentAccessRegistry } from './attachment-access';

const ATTACHMENT_LABEL = 'Anexo';

@Injectable()
export class DownloadAttachmentUseCase {
  constructor(
    private readonly repository: AttachmentRepository,
    private readonly storage: FileStorage,
    private readonly access: AttachmentAccessRegistry,
  ) {}

  async execute(id: string, user: AuthUser): Promise<{ fileName: string; contentType: string; bytes: Buffer }> {
    const attachment = await this.repository.findById(id);
    if (!attachment) {
      throw new ResourceNotFoundError(ATTACHMENT_LABEL);
    }
    const canRead =
      attachment.ownerType && attachment.ownerId
        ? await this.access.canRead(attachment.ownerType, attachment.ownerId, user)
        : attachment.uploadedById === user.userId;
    // 404 em vez de 403: não revela a existência de anexos de outros registros (BOLA/IDOR).
    if (!canRead) {
      throw new ResourceNotFoundError(ATTACHMENT_LABEL);
    }
    const bytes = await this.storage.get(attachment.storageKey);
    return { fileName: attachment.fileName, contentType: attachment.contentType, bytes };
  }
}

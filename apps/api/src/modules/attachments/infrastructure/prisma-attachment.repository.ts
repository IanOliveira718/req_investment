import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTxHost } from '../../../shared/infrastructure/prisma.service';
import { AttachmentRepository, NewAttachment, StoredAttachment } from '../domain/attachment.ports';

const storedSelect = {
  id: true,
  kind: true,
  ownerType: true,
  ownerId: true,
  storageKey: true,
  fileName: true,
  contentType: true,
  size: true,
  uploadedById: true,
  detachedAt: true,
} as const;

@Injectable()
export class PrismaAttachmentRepository extends AttachmentRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  create(attachment: NewAttachment): Promise<StoredAttachment> {
    return this.db.attachment.create({ data: attachment, select: storedSelect });
  }

  findById(id: string): Promise<StoredAttachment | null> {
    return this.db.attachment.findUnique({ where: { id }, select: storedSelect });
  }

  findMany(ids: string[]): Promise<StoredAttachment[]> {
    return this.db.attachment.findMany({ where: { id: { in: ids } }, select: storedSelect });
  }

  async link(ids: string[], ownerType: string, ownerId: string): Promise<void> {
    await this.db.attachment.updateMany({
      where: { id: { in: ids }, ownerId: null },
      data: { ownerType, ownerId },
    });
    await this.db.attachment.updateMany({
      where: { id: { in: ids }, ownerType, ownerId, detachedAt: { not: null } },
      data: { detachedAt: null },
    });
  }

  async detach(ids: string[], at: Date): Promise<void> {
    await this.db.attachment.updateMany({ where: { id: { in: ids }, detachedAt: null }, data: { detachedAt: at } });
  }
}

import type { AttachmentKind } from '@reqinv/contracts';
import type { AllowedContentType } from './attachment-file';

export interface StoredAttachment {
  id: string;
  kind: AttachmentKind;
  ownerType: string | null;
  ownerId: string | null;
  storageKey: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedById: string;
  detachedAt: Date | null;
}

export interface NewAttachment {
  kind: AttachmentKind;
  storageKey: string;
  fileName: string;
  contentType: AllowedContentType;
  size: number;
  sha256: string;
  uploadedById: string;
}

/** Armazenamento dos bytes (disco local em dev; object storage S3/R2 em produção — ver ADR 0011). */
export abstract class FileStorage {
  abstract put(storageKey: string, bytes: Buffer): Promise<void>;
  abstract get(storageKey: string): Promise<Buffer>;
}

export abstract class AttachmentRepository {
  abstract create(attachment: NewAttachment): Promise<StoredAttachment>;
  abstract findById(id: string): Promise<StoredAttachment | null>;
  abstract findMany(ids: string[]): Promise<StoredAttachment[]>;
  abstract link(ids: string[], ownerType: string, ownerId: string): Promise<void>;
  abstract detach(ids: string[], at: Date): Promise<void>;
}

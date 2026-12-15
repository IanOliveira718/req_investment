import { Injectable, Logger } from '@nestjs/common';
import { ATTACHMENT_MAX_MB, type AttachmentDto, type AttachmentKind } from '@reqinv/contracts';
import { createHash, randomUUID } from 'node:crypto';
import type { AuthUser } from '../../../shared/application/auth-user';
import { detectContentType, sanitizeFileName } from '../domain/attachment-file';
import { InvalidAttachmentError } from '../domain/attachment.errors';
import { AttachmentRepository, FileStorage } from '../domain/attachment.ports';
import { Clock } from '../../../shared/domain/clock';

const BYTES_PER_MB = 1024 * 1024;
export const ATTACHMENT_MAX_BYTES = ATTACHMENT_MAX_MB * BYTES_PER_MB;

/**
 * Recebe o arquivo, confere tamanho e tipo real (magic bytes) e grava com nome aleatório.
 * O anexo nasce sem dono; é vinculado ao registro quando o formulário é salvo.
 */
@Injectable()
export class UploadAttachmentUseCase {
  private readonly logger = new Logger(UploadAttachmentUseCase.name);

  constructor(
    private readonly storage: FileStorage,
    private readonly repository: AttachmentRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: { kind: AttachmentKind; fileName: string; bytes: Buffer }, actor: AuthUser): Promise<AttachmentDto> {
    if (input.bytes.length === 0) {
      throw new InvalidAttachmentError('attachment-empty', 'O arquivo está vazio');
    }
    if (input.bytes.length > ATTACHMENT_MAX_BYTES) {
      throw new InvalidAttachmentError('attachment-too-large', `O arquivo excede o limite de ${ATTACHMENT_MAX_MB} MB`);
    }
    const contentType = detectContentType(input.bytes);
    if (!contentType) {
      throw new InvalidAttachmentError('attachment-type', 'Tipo de arquivo não aceito. Envie PDF, PNG, JPEG ou XML.');
    }
    const now = this.clock.now();
    const storageKey = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}`;
    await this.storage.put(storageKey, input.bytes);
    const stored = await this.repository.create({
      kind: input.kind,
      storageKey,
      fileName: sanitizeFileName(input.fileName, contentType),
      contentType,
      size: input.bytes.length,
      sha256: createHash('sha256').update(input.bytes).digest('hex'),
      uploadedById: actor.userId,
    });
    this.logger.log({ attachmentId: stored.id, userId: actor.userId, size: stored.size }, 'attachment uploaded');
    return {
      id: stored.id,
      kind: stored.kind,
      fileName: stored.fileName,
      contentType: stored.contentType,
      size: stored.size,
      uploadedAt: now.toISOString(),
      uploadedBy: { id: actor.userId, name: actor.name },
    };
  }
}

import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '../../config/env';
import { AttachmentAccessRegistry } from './application/attachment-access';
import { AttachmentLinker } from './application/attachment-linker';
import { DownloadAttachmentUseCase } from './application/download-attachment.use-case';
import { UploadAttachmentUseCase } from './application/upload-attachment.use-case';
import { AttachmentRepository, FileStorage } from './domain/attachment.ports';
import { LocalFileStorage } from './infrastructure/local-file-storage';
import { PrismaAttachmentRepository } from './infrastructure/prisma-attachment.repository';
import { AttachmentsController } from './presentation/attachments.controller';

@Module({
  controllers: [AttachmentsController],
  providers: [
    UploadAttachmentUseCase,
    DownloadAttachmentUseCase,
    AttachmentLinker,
    AttachmentAccessRegistry,
    { provide: AttachmentRepository, useClass: PrismaAttachmentRepository },
    {
      provide: FileStorage,
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => new LocalFileStorage(config.get('STORAGE_LOCAL_DIR', { infer: true })),
    },
  ],
  exports: [AttachmentLinker, AttachmentAccessRegistry],
})
export class AttachmentsModule {}

import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { AttachmentDto, UploadAttachmentQuery, uploadAttachmentQuerySchema } from '@reqinv/contracts';
import type { Response } from 'express';
import type { AuthUser } from '../../../shared/application/auth-user';
import { CurrentUser } from '../../../shared/presentation/decorators';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe';
import { DownloadAttachmentUseCase } from '../application/download-attachment.use-case';
import { UploadAttachmentUseCase } from '../application/upload-attachment.use-case';
import { InvalidAttachmentError } from '../domain/attachment.errors';

const FILE_NAME_HEADER = 'x-file-name';

function decodeFileName(header: string | undefined): string {
  if (!header) {
    return '';
  }
  try {
    return decodeURIComponent(header);
  } catch {
    // Nome mal codificado não impede o upload: o servidor usa um nome genérico.
    return '';
  }
}

@Controller('attachments')
export class AttachmentsController {
  constructor(
    private readonly uploadUseCase: UploadAttachmentUseCase,
    private readonly downloadUseCase: DownloadAttachmentUseCase,
  ) {}

  /** Upload do arquivo bruto (application/octet-stream); o nome vai no header X-File-Name (URI-encoded). */
  @Post()
  upload(
    @Query(new ZodValidationPipe(uploadAttachmentQuerySchema)) query: UploadAttachmentQuery,
    @Headers(FILE_NAME_HEADER) fileNameHeader: string | undefined,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ): Promise<AttachmentDto> {
    if (!Buffer.isBuffer(body)) {
      throw new InvalidAttachmentError('attachment-format', 'Envie o arquivo como application/octet-stream');
    }
    return this.uploadUseCase.execute({ kind: query.kind, fileName: decodeFileName(fileNameHeader), bytes: body }, user);
  }

  @Get(':id/content')
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.downloadUseCase.execute(id, user);
    response.setHeader('Content-Type', file.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`);
    return new StreamableFile(file.bytes);
  }
}

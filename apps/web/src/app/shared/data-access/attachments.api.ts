import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { AttachmentDto, AttachmentKind } from '@reqinv/contracts';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1/attachments';

/** Upload e download de anexos (genérico para os formulários do portal). */
@Injectable({ providedIn: 'root' })
export class AttachmentsApi {
  private readonly http = inject(HttpClient);

  upload(kind: AttachmentKind, file: File): Promise<AttachmentDto> {
    return firstValueFrom(
      this.http.post<AttachmentDto>(API, file, {
        params: { kind },
        headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
      }),
    );
  }

  /** URL relativa (mesma origem): o cookie de sessão acompanha o download. */
  contentUrl(id: string): string {
    return `${API}/${id}/content`;
  }
}

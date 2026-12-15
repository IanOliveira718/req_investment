import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  AccountingConclusionRequest,
  CursorPage,
  DuplicateCheckInput,
  DuplicateMatchDto,
  FiscalConclusionRequest,
  FormOptionsResponse,
  ScheduledMessageRequest,
  TopupDetailResponse,
  TopupPayload,
  TopupRegistrationRequest,
  TopupStatus,
  TopupSummaryDto,
} from '@reqinv/contracts';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1/prepaid-card-topups';

export type TopupListScope = 'mine' | 'queue' | 'all';

@Injectable({ providedIn: 'root' })
export class TopupsApi {
  private readonly http = inject(HttpClient);

  /** Centros de custo e categorias (mesmo endpoint de opções do portal). */
  formOptions(): Promise<FormOptionsResponse> {
    return firstValueFrom(this.http.get<FormOptionsResponse>('/api/v1/form-options'));
  }

  create(payload: TopupPayload, idempotencyKey: string): Promise<{ id: string; code: string }> {
    return firstValueFrom(
      this.http.post<{ id: string; code: string }>(API, payload, { headers: { 'Idempotency-Key': idempotencyKey } }),
    );
  }

  update(id: string, payload: TopupPayload): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${API}/${id}`, payload));
  }

  submit(id: string, payload: TopupPayload): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/${id}/submit`, payload));
  }

  cancel(id: string, comment: string | null): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/${id}/cancel`, { comment }));
  }

  detail(id: string): Promise<TopupDetailResponse> {
    return firstValueFrom(this.http.get<TopupDetailResponse>(`/api/v1/bff/prepaid-card-topup-detail/${id}`));
  }

  list(filter: { scope: TopupListScope; status: TopupStatus | ''; cursor: string | null }): Promise<CursorPage<TopupSummaryDto>> {
    let params = new HttpParams().set('scope', filter.scope).set('limit', 20);
    if (filter.status) {
      params = params.set('status', filter.status);
    }
    if (filter.cursor) {
      params = params.set('cursor', filter.cursor);
    }
    return firstValueFrom(this.http.get<CursorPage<TopupSummaryDto>>(API, { params }));
  }

  queueCount(): Promise<{ count: number }> {
    return firstValueFrom(this.http.get<{ count: number }>(`${API}/queue-count`));
  }

  duplicates(request: DuplicateCheckInput): Promise<DuplicateMatchDto[]> {
    return firstValueFrom(this.http.post<DuplicateMatchDto[]>(`${API}/duplicate-check`, request));
  }

  concludeAccounting(id: string, body: AccountingConclusionRequest): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/${id}/accounting`, body));
  }

  returnToRequester(id: string, reason: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/${id}/return`, { reason }));
  }

  concludeFiscal(id: string, body: FiscalConclusionRequest): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/${id}/fiscal`, body));
  }

  registerTopup(id: string, body: TopupRegistrationRequest, idempotencyKey: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/${id}/topup`, body, { headers: { 'Idempotency-Key': idempotencyKey } }));
  }

  updateMessage(id: string, body: ScheduledMessageRequest): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${API}/${id}/message`, body));
  }

  cancelMessage(id: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/${id}/message/cancel`, {}));
  }
}

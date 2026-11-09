import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  ApprovalInboxItemDto,
  CursorPage,
  DecideStepRequest,
  FormOptionsResponse,
  InvestmentRequestDto,
  InvestmentRequestHistoryEntryDto,
  InvestmentRequestPayload,
  InvestmentRequestStatus,
  InvestmentRequestSummaryDto,
} from '@reqinv/contracts';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1';

export interface RequestDetailView {
  request: InvestmentRequestDto;
  history: InvestmentRequestHistoryEntryDto[];
}

@Injectable({ providedIn: 'root' })
export class RequestsApi {
  private readonly http = inject(HttpClient);

  formOptions(): Promise<FormOptionsResponse> {
    return firstValueFrom(this.http.get<FormOptionsResponse>(`${API}/form-options`));
  }

  /** Idempotency-Key gerada uma vez por tentativa de envio do formulário. */
  create(payload: InvestmentRequestPayload, idempotencyKey: string): Promise<{ id: string; code: string }> {
    return firstValueFrom(
      this.http.post<{ id: string; code: string }>(`${API}/investment-requests`, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      }),
    );
  }

  update(id: string, payload: InvestmentRequestPayload): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${API}/investment-requests/${id}`, payload));
  }

  decide(id: string, decision: DecideStepRequest): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/investment-requests/${id}/decisions`, decision));
  }

  cancel(id: string, comment: string | null): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${API}/investment-requests/${id}/cancel`, { comment }));
  }

  detail(id: string): Promise<RequestDetailView> {
    return firstValueFrom(this.http.get<RequestDetailView>(`${API}/bff/investment-request-detail/${id}`));
  }

  list(filter: {
    scope: 'mine' | 'all';
    status: InvestmentRequestStatus | '';
    search: string;
    cursor: string | null;
  }): Promise<CursorPage<InvestmentRequestSummaryDto>> {
    let params = new HttpParams().set('scope', filter.scope).set('limit', 20);
    if (filter.status) {
      params = params.set('status', filter.status);
    }
    if (filter.search.trim()) {
      params = params.set('search', filter.search.trim());
    }
    if (filter.cursor) {
      params = params.set('cursor', filter.cursor);
    }
    return firstValueFrom(this.http.get<CursorPage<InvestmentRequestSummaryDto>>(`${API}/investment-requests`, { params }));
  }

  approvals(tab: 'pending' | 'decided', cursor: string | null): Promise<CursorPage<ApprovalInboxItemDto>> {
    let params = new HttpParams().set('tab', tab).set('limit', 20);
    if (cursor) {
      params = params.set('cursor', cursor);
    }
    return firstValueFrom(this.http.get<CursorPage<ApprovalInboxItemDto>>(`${API}/approvals`, { params }));
  }
}

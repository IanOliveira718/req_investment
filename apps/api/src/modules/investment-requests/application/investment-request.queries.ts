import type {
  ApprovalInboxItemDto,
  CursorPage,
  InvestmentRequestDto,
  InvestmentRequestHistoryEntryDto,
  InvestmentRequestSummaryDto,
  ListApprovalsQuery,
  ListInvestmentRequestsQuery,
} from '@reqinv/contracts';

export interface RequestAccessInfo {
  requesterId: string;
  status: InvestmentRequestDto['status'];
  steps: Array<{ areaId: string; stage: 'CONTROLADORIA' | 'AREA'; status: string }>;
}

export interface ApproverViewer {
  userId: string;
  areaIds: readonly string[];
}

/** Port de leitura (read models) das solicitações. */
export abstract class InvestmentRequestQueries {
  abstract getDetail(
    id: string,
  ): Promise<{ request: Omit<InvestmentRequestDto, 'permissions'>; access: RequestAccessInfo } | null>;
  abstract list(
    query: ListInvestmentRequestsQuery,
    requesterId: string | null,
  ): Promise<CursorPage<InvestmentRequestSummaryDto>>;
  abstract inbox(query: ListApprovalsQuery, viewer: ApproverViewer): Promise<CursorPage<ApprovalInboxItemDto>>;
  abstract pendingCount(viewer: ApproverViewer): Promise<number>;
  abstract history(id: string): Promise<InvestmentRequestHistoryEntryDto[]>;
}

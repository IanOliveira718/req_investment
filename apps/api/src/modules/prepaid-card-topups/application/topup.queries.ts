import type {
  CursorPage,
  DuplicateCheckRequest,
  DuplicateMatchDto,
  ScheduledMessageDto,
  TopupDto,
  TopupHistoryEntryDto,
  TopupStatus,
  TopupSummaryDto,
} from '@reqinv/contracts';
import type { TopupAccess } from './topup-access-policy';

export type TopupDetail = Omit<TopupDto, 'permissions'>;

export interface TopupListFilter {
  requesterId?: string;
  excludeRequesterId?: string;
  statuses?: TopupStatus[];
  /** Escopo "todas": rascunhos de outras pessoas nunca aparecem. */
  hideOthersDraftsOf?: string;
  cursor?: string;
  limit: number;
}

/** Lado de leitura (CQRS leve): DTOs montados direto do banco. */
export abstract class TopupQueries {
  abstract access(id: string): Promise<TopupAccess | null>;
  abstract detail(id: string): Promise<TopupDetail | null>;
  abstract history(id: string): Promise<TopupHistoryEntryDto[]>;
  abstract list(filter: TopupListFilter): Promise<CursorPage<TopupSummaryDto>>;
  abstract findDuplicates(notes: DuplicateCheckRequest['notes'], excludeTopupId: string | null): Promise<DuplicateMatchDto[]>;
  abstract latestMessage(topupId: string): Promise<ScheduledMessageDto | null>;
  /** Nomes legíveis (código do centro de custo, nome do arquivo) para o LOG. */
  abstract names(costCenterIds: string[], attachmentIds: string[]): Promise<{ costCenters: Map<string, string>; attachments: Map<string, string> }>;
}

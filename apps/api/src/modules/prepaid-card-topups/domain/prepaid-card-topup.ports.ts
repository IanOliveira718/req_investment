import type { TopupState } from './prepaid-card-topup';

export const TOPUP_OWNER_TYPE = 'PREPAID_CARD_TOPUP';

export interface CreatedTopup {
  id: string;
  seq: number;
  createdAt: Date;
}

export interface StoredTopup {
  state: TopupState;
  seq: number;
  createdAt: Date;
}

export abstract class PrepaidCardTopupRepository {
  abstract findById(id: string): Promise<StoredTopup | null>;
  abstract create(state: TopupState): Promise<CreatedTopup>;
  /** Grava o estado com concorrência otimista; lança TopupConcurrentModificationError se mudou. */
  abstract save(state: TopupState): Promise<void>;
}

/** Cadastros de apoio usados nas validações (centros de custo e categorias ativos). */
export abstract class TopupReferenceData {
  abstract activeCostCenterIds(ids: string[]): Promise<Set<string>>;
  abstract activeCategories(): Promise<Set<string>>;
}

export interface ScheduledMessageState {
  id: string | null;
  ownerId: string;
  status: 'SCHEDULED' | 'SENDING' | 'SENT' | 'FAILED' | 'CANCELED';
  sendAt: Date;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  attachmentIds: string[];
  createdById: string;
}

export abstract class ScheduledMessageRepository {
  /** Mensagem mais recente da solicitação. */
  abstract findLatest(ownerType: string, ownerId: string): Promise<ScheduledMessageState | null>;
  abstract create(ownerType: string, message: ScheduledMessageState): Promise<string>;
  /** Atualiza somente se ainda não começou a ser enviada; devolve false se o worker já a pegou. */
  abstract updateIfEditable(message: ScheduledMessageState): Promise<boolean>;
}

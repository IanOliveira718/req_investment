import type { FieldChange } from '@reqinv/contracts';

export interface AuditEntry {
  entityType: string;
  entityId: string;
  action: string;
  actorId: string | null;
  changes?: FieldChange[];
  comment?: string | null;
  ipAddress?: string | null;
}

/** Trilha de auditoria (separada do log técnico). Grava na mesma transação do use case. */
export abstract class AuditTrail {
  abstract record(entry: AuditEntry): Promise<void>;
}

export interface OutboxMessage {
  type: string;
  payload: Record<string, unknown>;
}

/** Outbox transacional: efeitos colaterais (e-mails) saem pelo worker. */
export abstract class Outbox {
  abstract add(message: OutboxMessage): Promise<void>;
}

/** Dados da requisição atual úteis à auditoria ("de onde"). */
export abstract class RequestMetadata {
  abstract ipAddress(): string | null;
}

export type IdempotencyOutcome =
  | { state: 'new' }
  | { state: 'replay'; status: number; body: unknown }
  | { state: 'in-progress' }
  | { state: 'mismatch' };

/** Armazenamento das chaves de idempotência (24h). */
export abstract class IdempotencyStore {
  abstract begin(input: {
    userId: string;
    key: string;
    requestHash: string;
    now: Date;
    expiresAt: Date;
  }): Promise<IdempotencyOutcome>;
  abstract complete(input: { userId: string; key: string; status: number; body: unknown }): Promise<void>;
  abstract release(input: { userId: string; key: string }): Promise<void>;
}

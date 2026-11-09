import type { LookupType } from '@reqinv/contracts';
import type { InvestmentRequest, ValidatorArea } from './investment-request';

export abstract class InvestmentRequestRepository {
  abstract findById(id: string): Promise<InvestmentRequest | null>;
  /** Insere e retorna o id gerado. */
  abstract create(request: InvestmentRequest): Promise<{ id: string; seq: number; createdAt: Date }>;
  /** Persiste com controle otimista; lança ConcurrentModificationError se a versão mudou. */
  abstract save(request: InvestmentRequest, now: Date): Promise<void>;
}

export interface HeaderReferences {
  directorateId: string;
  areaId: string;
  costCenterId: string;
}

/** Dados de referência necessários para validar e encaminhar solicitações. */
export abstract class ReferenceData {
  /** Retorna mensagem de erro (PT-BR) quando o cabeçalho é inválido; null quando válido. */
  abstract validateHeader(header: HeaderReferences): Promise<string | null>;
  abstract activeLookupLabels(type: LookupType): Promise<Set<string>>;
  /** Controladoria com ao menos um responsável; null se não configurada. */
  abstract controladoriaAreaId(): Promise<string | null>;
  abstract validatorAreas(): Promise<ValidatorArea[]>;
  abstract names(ids: { directorateIds: string[]; areaIds: string[]; costCenterIds: string[] }): Promise<Map<string, string>>;
}

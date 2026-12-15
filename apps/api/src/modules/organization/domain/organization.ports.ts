import type { LookupType } from '@reqinv/contracts';
import type { AreaState } from './area';

export interface StoredArea extends AreaState {
  id: string;
  isControladoria: boolean;
  isSystemArea: boolean;
}

export interface StoredDirectorate {
  id: string;
  name: string;
  isActive: boolean;
}

export interface StoredCostCenter {
  id: string;
  code: string;
  name: string;
  areaId: string;
  isActive: boolean;
}

export interface StoredLookupOption {
  id: string;
  type: LookupType;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

/**
 * Repositório do contexto de organização. Violações de unicidade (nome, código, validação)
 * são convertidas em ConflictError pela implementação.
 */
export abstract class OrganizationRepository {
  abstract findArea(id: string): Promise<StoredArea | null>;
  abstract saveArea(id: string | null, state: AreaState): Promise<string>;
  abstract findDirectorate(id: string): Promise<StoredDirectorate | null>;
  abstract saveDirectorate(id: string | null, state: Omit<StoredDirectorate, 'id'>): Promise<string>;
  abstract findCostCenter(id: string): Promise<StoredCostCenter | null>;
  abstract saveCostCenter(id: string | null, state: Omit<StoredCostCenter, 'id'>): Promise<string>;
  abstract findLookupOption(id: string): Promise<StoredLookupOption | null>;
  abstract saveLookupOption(id: string | null, state: Omit<StoredLookupOption, 'id'>): Promise<string>;
  /** Nomes para exibição na auditoria (usuários, áreas, diretorias). */
  abstract userNames(ids: readonly string[]): Promise<Map<string, string>>;
  abstract areaName(id: string): Promise<string | null>;
  abstract directorateName(id: string): Promise<string | null>;
}

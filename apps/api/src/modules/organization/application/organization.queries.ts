import type {
  AreaDto,
  CostCenterDto,
  DirectorateDto,
  FormOptionsResponse,
  LookupOptionDto,
} from '@reqinv/contracts';

/**
 * Leituras de cadastros. Listas pequenas e fechadas: carregadas inteiras (exceção à paginação, Seção 10).
 */
export abstract class OrganizationQueries {
  abstract listAreas(): Promise<AreaDto[]>;
  abstract listDirectorates(): Promise<DirectorateDto[]>;
  abstract listCostCenters(): Promise<CostCenterDto[]>;
  abstract listLookupOptions(): Promise<LookupOptionDto[]>;
  abstract getFormOptions(): Promise<FormOptionsResponse>;
}

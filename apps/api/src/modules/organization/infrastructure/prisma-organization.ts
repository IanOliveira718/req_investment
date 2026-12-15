import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '@prisma/client';
import {
  AreaDto,
  CostCenterDto,
  DirectorateDto,
  FormOptionsResponse,
  LOOKUP_TYPES,
  LookupOptionDto,
  LookupType,
} from '@reqinv/contracts';
import { CONTROLADORIA_SYSTEM_KEY } from '../../../shared/domain/controladoria';
import { ConflictError } from '../../../shared/domain/domain-error';
import { PrismaService, PrismaTxHost } from '../../../shared/infrastructure/prisma.service';
import { OrganizationQueries } from '../application/organization.queries';
import type { AreaState } from '../domain/area';
import {
  OrganizationRepository,
  StoredArea,
  StoredCostCenter,
  StoredDirectorate,
  StoredLookupOption,
} from '../domain/organization.ports';

const PRISMA_UNIQUE_VIOLATION = 'P2002';

/** Converte violação de unicidade do Postgres em erro de domínio com mensagem segura. */
async function withUniqueGuard<T>(operation: () => Promise<T>, message: string): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === PRISMA_UNIQUE_VIOLATION) {
      throw new ConflictError('unique-violation', message);
    }
    throw error;
  }
}

@Injectable()
export class PrismaOrganizationRepository extends OrganizationRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  async findArea(id: string): Promise<StoredArea | null> {
    const row = await this.db.area.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        systemKey: true,
        validationKey: true,
        directorateId: true,
        isActive: true,
        members: { select: { userId: true } },
      },
    });
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      name: row.name,
      isControladoria: row.systemKey === CONTROLADORIA_SYSTEM_KEY,
      isSystemArea: row.systemKey !== null,
      validationKey: row.validationKey,
      directorateId: row.directorateId,
      isActive: row.isActive,
      memberIds: row.members.map((member) => member.userId),
    };
  }

  saveArea(id: string | null, state: AreaState): Promise<string> {
    const message = 'Já existe uma área com este nome ou vinculada a esta validação';
    return withUniqueGuard(async () => {
      const data = {
        name: state.name,
        validationKey: state.validationKey,
        directorateId: state.directorateId,
        isActive: state.isActive,
      };
      const areaId = id
        ? (await this.db.area.update({ where: { id }, data, select: { id: true } })).id
        : (await this.db.area.create({ data, select: { id: true } })).id;
      await this.db.areaMember.deleteMany({ where: { areaId, userId: { notIn: state.memberIds } } });
      await this.db.areaMember.createMany({
        data: state.memberIds.map((userId) => ({ areaId, userId })),
        skipDuplicates: true,
      });
      return areaId;
    }, message);
  }

  findDirectorate(id: string): Promise<StoredDirectorate | null> {
    return this.db.directorate.findUnique({ where: { id }, select: { id: true, name: true, isActive: true } });
  }

  saveDirectorate(id: string | null, state: Omit<StoredDirectorate, 'id'>): Promise<string> {
    return withUniqueGuard(async () => {
      const row = id
        ? await this.db.directorate.update({ where: { id }, data: state, select: { id: true } })
        : await this.db.directorate.create({ data: state, select: { id: true } });
      return row.id;
    }, 'Já existe uma diretoria com este nome');
  }

  findCostCenter(id: string): Promise<StoredCostCenter | null> {
    return this.db.costCenter.findUnique({
      where: { id },
      select: { id: true, code: true, name: true, areaId: true, isActive: true },
    });
  }

  saveCostCenter(id: string | null, state: Omit<StoredCostCenter, 'id'>): Promise<string> {
    return withUniqueGuard(async () => {
      const row = id
        ? await this.db.costCenter.update({ where: { id }, data: state, select: { id: true } })
        : await this.db.costCenter.create({ data: state, select: { id: true } });
      return row.id;
    }, 'Já existe um centro de custo com este código');
  }

  findLookupOption(id: string): Promise<StoredLookupOption | null> {
    return this.db.lookupOption.findUnique({
      where: { id },
      select: { id: true, type: true, label: true, sortOrder: true, isActive: true },
    });
  }

  saveLookupOption(id: string | null, state: Omit<StoredLookupOption, 'id'>): Promise<string> {
    return withUniqueGuard(async () => {
      const row = id
        ? await this.db.lookupOption.update({ where: { id }, data: state, select: { id: true } })
        : await this.db.lookupOption.create({ data: state, select: { id: true } });
      return row.id;
    }, 'Já existe uma opção com este texto nesta lista');
  }

  async userNames(ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.db.user.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, name: true },
    });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  async areaName(id: string): Promise<string | null> {
    return (await this.db.area.findUnique({ where: { id }, select: { name: true } }))?.name ?? null;
  }

  async directorateName(id: string): Promise<string | null> {
    return (await this.db.directorate.findUnique({ where: { id }, select: { name: true } }))?.name ?? null;
  }
}

@Injectable()
export class PrismaOrganizationQueries extends OrganizationQueries {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listAreas(): Promise<AreaDto[]> {
    const rows = await this.prisma.area.findMany({
      select: {
        id: true,
        name: true,
        systemKey: true,
        validationKey: true,
        directorateId: true,
        isActive: true,
        members: { select: { user: { select: { id: true, name: true } } } },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      isControladoria: row.systemKey === CONTROLADORIA_SYSTEM_KEY,
      isSystemArea: row.systemKey !== null,
      validationKey: row.validationKey,
      directorateId: row.directorateId,
      isActive: row.isActive,
      members: row.members
        .map((member) => member.user)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    }));
  }

  listDirectorates(): Promise<DirectorateDto[]> {
    return this.prisma.directorate.findMany({
      select: { id: true, name: true, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  listCostCenters(): Promise<CostCenterDto[]> {
    return this.prisma.costCenter.findMany({
      select: { id: true, code: true, name: true, areaId: true, isActive: true },
      orderBy: { code: 'asc' },
    });
  }

  listLookupOptions(): Promise<LookupOptionDto[]> {
    return this.prisma.lookupOption.findMany({
      select: { id: true, type: true, label: true, sortOrder: true, isActive: true },
      orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
    });
  }

  async getFormOptions(): Promise<FormOptionsResponse> {
    const [directorates, areas, costCenters, lookups] = await Promise.all([
      this.prisma.directorate.findMany({
        where: { isActive: true },
        select: { id: true, name: true, isActive: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.area.findMany({
        // As áreas de sistema do fluxo de recarga (Contábil, Fiscal, Financeiro) não entram no
        // formulário da Requisição de Investimento, que continua igual ao que era antes do portal.
        where: { isActive: true, OR: [{ systemKey: null }, { systemKey: CONTROLADORIA_SYSTEM_KEY }] },
        select: { id: true, name: true, directorateId: true, validationKey: true, systemKey: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.costCenter.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true, areaId: true, isActive: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.lookupOption.findMany({
        where: { isActive: true },
        select: { type: true, label: true },
        orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
      }),
    ]);
    const lookupsByType = Object.fromEntries(LOOKUP_TYPES.map((type) => [type, [] as string[]])) as Record<
      LookupType,
      string[]
    >;
    for (const option of lookups) {
      lookupsByType[option.type].push(option.label);
    }
    return {
      directorates,
      areas: areas.map(({ systemKey, ...area }) => ({
        ...area,
        isControladoria: systemKey === CONTROLADORIA_SYSTEM_KEY,
      })),
      costCenters,
      lookups: lookupsByType,
    };
  }
}

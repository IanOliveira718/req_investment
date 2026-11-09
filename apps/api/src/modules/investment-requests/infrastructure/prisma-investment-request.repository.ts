import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '@prisma/client';
import { Money } from '@reqinv/br-utils';
import { LookupType } from '@reqinv/contracts';
import { CONTROLADORIA_SYSTEM_KEY } from '../../../shared/domain/controladoria';
import type { PrismaTxHost } from '../../../shared/infrastructure/prisma.service';
import type { InvestmentDetails } from '../domain/investment-details';
import { InvestmentRequest, ValidatorArea } from '../domain/investment-request';
import { ConcurrentModificationError } from '../domain/investment-request.errors';
import {
  HeaderReferences,
  InvestmentRequestRepository,
  ReferenceData,
} from '../domain/investment-request.ports';

const requestInclude = {
  items: { orderBy: { position: 'asc' } },
  steps: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.InvestmentRequestInclude;

type RequestRow = Prisma.InvestmentRequestGetPayload<{ include: typeof requestInclude }>;

function toMoney(value: Prisma.Decimal | null): Money | null {
  return value === null ? null : Money.fromDecimalString(value.toFixed(2));
}

function toIsoDate(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function toDetails(row: RequestRow): InvestmentDetails {
  return {
    directorateId: row.directorateId,
    areaId: row.areaId,
    costCenterId: row.costCenterId,
    isInBudget2026: row.isInBudget2026,
    investmentCharacteristic: row.investmentCharacteristic,
    returnIndicators: row.returnIndicators,
    requiredValidations: row.requiredValidations,
    isNewProject: row.isNewProject,
    projectName: row.projectName,
    accountingItem: row.accountingItem,
    assetDescription: row.assetDescription,
    items: row.isInBudget2026
      ? []
      : row.items.map((item) => ({ quantity: item.quantity ?? 0, description: item.description })),
    projectEndEstimate: toIsoDate(row.projectEndEstimate),
    spendEstimate: toMoney(row.spendEstimate),
    justification: row.justification,
    orders: row.isInBudget2026
      ? row.items.map((item) => ({ description: item.description, detail: item.detail ?? '' }))
      : [],
    observations: row.observations,
    budgetedSpendEstimate: toMoney(row.budgetedSpendEstimate),
    currentSpendEstimate: toMoney(row.currentSpendEstimate),
  };
}

function toColumns(details: InvestmentDetails) {
  const decimal = (money: Money | null) => (money ? new Prisma.Decimal(money.toDecimalString()) : null);
  return {
    directorateId: details.directorateId,
    areaId: details.areaId,
    costCenterId: details.costCenterId,
    isInBudget2026: details.isInBudget2026,
    investmentCharacteristic: details.investmentCharacteristic,
    returnIndicators: details.returnIndicators,
    requiredValidations: details.requiredValidations,
    isNewProject: details.isNewProject,
    projectName: details.projectName,
    accountingItem: details.accountingItem,
    assetDescription: details.assetDescription,
    projectEndEstimate: details.projectEndEstimate ? new Date(`${details.projectEndEstimate}T00:00:00Z`) : null,
    spendEstimate: decimal(details.spendEstimate),
    justification: details.justification,
    observations: details.observations,
    budgetedSpendEstimate: decimal(details.budgetedSpendEstimate),
    currentSpendEstimate: decimal(details.currentSpendEstimate),
  };
}

function toItemRows(details: InvestmentDetails) {
  if (details.isInBudget2026) {
    return details.orders.map((order, index) => ({
      position: index + 1,
      quantity: null,
      description: order.description,
      detail: order.detail,
    }));
  }
  return details.items.map((item, index) => ({
    position: index + 1,
    quantity: item.quantity,
    description: item.description,
    detail: null,
  }));
}

@Injectable()
export class PrismaInvestmentRequestRepository extends InvestmentRequestRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  async findById(id: string): Promise<InvestmentRequest | null> {
    const row = await this.db.investmentRequest.findUnique({ where: { id }, include: requestInclude });
    if (!row) {
      return null;
    }
    return InvestmentRequest.restore({
      id: row.id,
      seq: row.seq,
      status: row.status,
      requesterId: row.requesterId,
      details: toDetails(row),
      steps: row.steps.map((step) => ({
        areaId: step.areaId,
        stage: step.stage,
        status: step.status,
        decidedById: step.decidedById,
        decidedAt: step.decidedAt,
        comment: step.comment,
      })),
      decidedAt: row.decidedAt,
      createdAt: row.createdAt,
      version: row.updatedAt,
    });
  }

  async create(request: InvestmentRequest): Promise<{ id: string; seq: number; createdAt: Date }> {
    const state = request.snapshot();
    return this.db.investmentRequest.create({
      data: {
        ...toColumns(state.details),
        status: state.status,
        requesterId: state.requesterId,
        items: { create: toItemRows(state.details) },
        steps: {
          create: state.steps.map((step) => ({
            areaId: step.areaId,
            stage: step.stage,
            status: step.status,
          })),
        },
      },
      select: { id: true, seq: true, createdAt: true },
    });
  }

  async save(request: InvestmentRequest, now: Date): Promise<void> {
    const state = request.snapshot();
    if (!state.id || !state.version) {
      throw new Error('Cannot save an investment request that was not loaded from the repository');
    }
    const { count } = await this.db.investmentRequest.updateMany({
      where: { id: state.id, updatedAt: state.version },
      data: { ...toColumns(state.details), status: state.status, decidedAt: state.decidedAt, updatedAt: now },
    });
    if (count === 0) {
      throw new ConcurrentModificationError();
    }
    await this.db.investmentRequestItem.deleteMany({ where: { requestId: state.id } });
    await this.db.investmentRequestItem.createMany({
      data: toItemRows(state.details).map((item) => ({ ...item, requestId: state.id as string })),
    });
    await this.db.approvalStep.deleteMany({
      where: { requestId: state.id, areaId: { notIn: state.steps.map((step) => step.areaId) } },
    });
    for (const step of state.steps) {
      const data = {
        stage: step.stage,
        status: step.status,
        decidedById: step.decidedById,
        decidedAt: step.decidedAt,
        comment: step.comment,
      };
      await this.db.approvalStep.upsert({
        where: { requestId_areaId: { requestId: state.id, areaId: step.areaId } },
        create: { ...data, requestId: state.id, areaId: step.areaId },
        update: data,
      });
    }
  }
}

@Injectable()
export class PrismaReferenceData extends ReferenceData {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  async validateHeader(header: HeaderReferences): Promise<string | null> {
    const [directorate, area, costCenter] = await Promise.all([
      this.db.directorate.findUnique({ where: { id: header.directorateId }, select: { isActive: true } }),
      this.db.area.findUnique({ where: { id: header.areaId }, select: { isActive: true, directorateId: true } }),
      this.db.costCenter.findUnique({ where: { id: header.costCenterId }, select: { isActive: true, areaId: true } }),
    ]);
    if (!directorate?.isActive) {
      return 'Diretoria inválida ou inativa';
    }
    if (!area?.isActive) {
      return 'Área inválida ou inativa';
    }
    if (area.directorateId !== null && area.directorateId !== header.directorateId) {
      return 'A área selecionada não pertence à diretoria informada';
    }
    if (!costCenter?.isActive) {
      return 'Centro de custo inválido ou inativo';
    }
    if (costCenter.areaId !== header.areaId) {
      return 'O centro de custo selecionado não pertence à área informada';
    }
    return null;
  }

  async activeLookupLabels(type: LookupType): Promise<Set<string>> {
    const rows = await this.db.lookupOption.findMany({ where: { type, isActive: true }, select: { label: true } });
    return new Set(rows.map((row) => row.label));
  }

  async controladoriaAreaId(): Promise<string | null> {
    const area = await this.db.area.findFirst({
      where: { systemKey: CONTROLADORIA_SYSTEM_KEY, isActive: true, members: { some: { user: { isActive: true } } } },
      select: { id: true },
    });
    return area?.id ?? null;
  }

  async validatorAreas(): Promise<ValidatorArea[]> {
    const rows = await this.db.area.findMany({
      where: { validationKey: { not: null }, isActive: true, members: { some: { user: { isActive: true } } } },
      select: { id: true, validationKey: true },
    });
    return rows.flatMap((row) => (row.validationKey ? [{ areaId: row.id, validationKey: row.validationKey }] : []));
  }

  async names(ids: { directorateIds: string[]; areaIds: string[]; costCenterIds: string[] }): Promise<Map<string, string>> {
    const [directorates, areas, costCenters] = await Promise.all([
      this.db.directorate.findMany({ where: { id: { in: ids.directorateIds } }, select: { id: true, name: true } }),
      this.db.area.findMany({ where: { id: { in: ids.areaIds } }, select: { id: true, name: true } }),
      this.db.costCenter.findMany({ where: { id: { in: ids.costCenterIds } }, select: { id: true, code: true, name: true } }),
    ]);
    return new Map([
      ...directorates.map((row) => [row.id, row.name] as const),
      ...areas.map((row) => [row.id, row.name] as const),
      ...costCenters.map((row) => [row.id, `${row.code} — ${row.name}`] as const),
    ]);
  }
}

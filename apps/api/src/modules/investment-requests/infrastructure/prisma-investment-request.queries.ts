import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  ApprovalInboxItemDto,
  CursorPage,
  FieldChange,
  InvestmentRequestDto,
  InvestmentRequestHistoryEntryDto,
  InvestmentRequestSummaryDto,
  ListApprovalsQuery,
  ListInvestmentRequestsQuery,
} from '@reqinv/contracts';
import { PrismaService } from '../../../shared/infrastructure/prisma.service';
import {
  ApproverViewer,
  InvestmentRequestQueries,
  RequestAccessInfo,
} from '../application/investment-request.queries';
import { validationsFrom } from '../application/details-mapper';
import { INVESTMENT_REQUEST_ENTITY } from '../application/request-event-publisher';
import { formatRequestCode, parseRequestCodeSearch } from '../domain/request-code';

const summarySelect = {
  id: true,
  seq: true,
  status: true,
  createdAt: true,
  isInBudget2026: true,
  spendEstimate: true,
  currentSpendEstimate: true,
  requester: { select: { id: true, name: true } },
  area: { select: { id: true, name: true } },
  costCenter: { select: { code: true, name: true } },
  steps: {
    where: { stage: 'AREA', status: 'PENDING' },
    select: { area: { select: { name: true } } },
  },
} satisfies Prisma.InvestmentRequestSelect;

type SummaryRow = Prisma.InvestmentRequestGetPayload<{ select: typeof summarySelect }>;

const decimalToString = (value: Prisma.Decimal | null): string | null => (value ? value.toFixed(2) : null);

function toSummary(row: SummaryRow): InvestmentRequestSummaryDto {
  return {
    id: row.id,
    code: formatRequestCode(row.seq, row.createdAt),
    status: row.status,
    requester: row.requester,
    area: row.area,
    costCenter: row.costCenter,
    isInBudget2026: row.isInBudget2026,
    estimatedAmount:
      decimalToString(row.isInBudget2026 ? row.currentSpendEstimate : row.spendEstimate) ?? '0.00',
    pendingAreaNames: row.steps.map((step) => step.area.name),
    createdAt: row.createdAt.toISOString(),
  };
}

function page<T extends { id: string }>(rows: T[], limit: number): { items: T[]; meta: CursorPage<T>['meta'] } {
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return { items, meta: { hasMore, nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null } };
}

@Injectable()
export class PrismaInvestmentRequestQueries extends InvestmentRequestQueries {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async getDetail(
    id: string,
  ): Promise<{ request: Omit<InvestmentRequestDto, 'permissions'>; access: RequestAccessInfo } | null> {
    const row = await this.prisma.investmentRequest.findUnique({
      where: { id },
      include: {
        requester: { select: { id: true, name: true } },
        directorate: { select: { id: true, name: true } },
        area: { select: { id: true, name: true } },
        costCenter: { select: { id: true, code: true, name: true } },
        items: { orderBy: { position: 'asc' } },
        steps: {
          orderBy: [{ stage: 'asc' }, { createdAt: 'asc' }],
          include: {
            area: { select: { id: true, name: true } },
            decidedBy: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!row) {
      return null;
    }
    const request: Omit<InvestmentRequestDto, 'permissions'> = {
      id: row.id,
      code: formatRequestCode(row.seq, row.createdAt),
      status: row.status,
      requester: row.requester,
      directorate: row.directorate,
      area: row.area,
      costCenter: row.costCenter,
      isInBudget2026: row.isInBudget2026,
      investmentCharacteristic: row.investmentCharacteristic,
      returnIndicators: row.returnIndicators,
      validations: validationsFrom(row.requiredValidations),
      isNewProject: row.isNewProject,
      projectName: row.projectName,
      accountingItem: row.accountingItem,
      assetDescription: row.assetDescription,
      items: row.isInBudget2026
        ? []
        : row.items.map((item) => ({ quantity: item.quantity ?? 0, description: item.description })),
      projectEndEstimate: row.projectEndEstimate ? row.projectEndEstimate.toISOString().slice(0, 10) : null,
      spendEstimate: decimalToString(row.spendEstimate),
      justification: row.justification,
      orders: row.isInBudget2026
        ? row.items.map((item) => ({ description: item.description, detail: item.detail ?? '' }))
        : [],
      observations: row.observations,
      budgetedSpendEstimate: decimalToString(row.budgetedSpendEstimate),
      currentSpendEstimate: decimalToString(row.currentSpendEstimate),
      steps: row.steps.map((step) => ({
        id: step.id,
        stage: step.stage,
        area: step.area,
        status: step.status,
        decidedBy: step.decidedBy,
        decidedAt: step.decidedAt?.toISOString() ?? null,
        comment: step.comment,
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      decidedAt: row.decidedAt?.toISOString() ?? null,
    };
    return {
      request,
      access: {
        requesterId: row.requesterId,
        status: row.status,
        steps: row.steps.map((step) => ({ areaId: step.areaId, stage: step.stage, status: step.status })),
      },
    };
  }

  async list(
    query: ListInvestmentRequestsQuery,
    requesterId: string | null,
  ): Promise<CursorPage<InvestmentRequestSummaryDto>> {
    const seq = query.search ? parseRequestCodeSearch(query.search) : null;
    const rows = await this.prisma.investmentRequest.findMany({
      where: {
        ...(requesterId ? { requesterId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.search ? { seq: seq ?? -1 } : {}),
      },
      select: summarySelect,
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const { items, meta } = page(rows, query.limit);
    return { data: items.map(toSummary), meta };
  }

  private pendingStepWhere(viewer: ApproverViewer): Prisma.ApprovalStepWhereInput {
    return {
      areaId: { in: [...viewer.areaIds] },
      status: 'PENDING',
      request: { requesterId: { not: viewer.userId } },
      OR: [
        { stage: 'CONTROLADORIA', request: { status: 'PENDING_CONTROLADORIA' } },
        { stage: 'AREA', request: { status: 'PENDING_AREAS' } },
      ],
    };
  }

  async inbox(query: ListApprovalsQuery, viewer: ApproverViewer): Promise<CursorPage<ApprovalInboxItemDto>> {
    const where: Prisma.ApprovalStepWhereInput =
      query.tab === 'pending' ? this.pendingStepWhere(viewer) : { decidedById: viewer.userId };
    const rows = await this.prisma.approvalStep.findMany({
      where,
      select: {
        id: true,
        stage: true,
        status: true,
        createdAt: true,
        decidedAt: true,
        area: { select: { id: true, name: true } },
        request: { select: summarySelect },
      },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const { items, meta } = page(rows, query.limit);
    return {
      data: items.map((row) => ({
        ...toSummary(row.request),
        step: {
          id: row.id,
          stage: row.stage,
          area: row.area,
          status: row.status,
          decidedAt: row.decidedAt?.toISOString() ?? null,
          waitingSince: row.createdAt.toISOString(),
        },
      })),
      meta,
    };
  }

  pendingCount(viewer: ApproverViewer): Promise<number> {
    if (viewer.areaIds.length === 0) {
      return Promise.resolve(0);
    }
    return this.prisma.approvalStep.count({ where: this.pendingStepWhere(viewer) });
  }

  async history(id: string): Promise<InvestmentRequestHistoryEntryDto[]> {
    const entries = await this.prisma.auditLog.findMany({
      where: { entityType: INVESTMENT_REQUEST_ENTITY, entityId: id },
      orderBy: { id: 'asc' },
      select: { id: true, action: true, actorId: true, changes: true, comment: true, createdAt: true },
    });
    const actorIds = [...new Set(entries.flatMap((entry) => (entry.actorId ? [entry.actorId] : [])))];
    const actors = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true },
    });
    const actorById = new Map(actors.map((actor) => [actor.id, actor]));
    return entries.map((entry) => ({
      id: entry.id,
      action: entry.action,
      actor: entry.actorId ? (actorById.get(entry.actorId) ?? null) : null,
      changes: Array.isArray(entry.changes) ? (entry.changes as unknown as FieldChange[]) : [],
      comment: entry.comment,
      createdAt: entry.createdAt.toISOString(),
    }));
  }
}

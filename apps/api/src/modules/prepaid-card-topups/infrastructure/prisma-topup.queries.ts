import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  formatTopupCode,
  noteIdentityKeys,
  sumExpenses,
  type AttachmentDto,
  type CursorPage,
  type DuplicateCheckRequest,
  type DuplicateMatchDto,
  type FieldChange,
  type ScheduledMessageDto,
  type TopupDraftExpenseDto,
  type TopupHistoryEntryDto,
  type TopupSummaryDto,
} from '@reqinv/contracts';
import { PrismaService } from '../../../shared/infrastructure/prisma.service';
import type { TopupAccess } from '../application/topup-access-policy';
import { TopupDetail, TopupListFilter, TopupQueries } from '../application/topup.queries';
import { TOPUP_ENTITY } from '../application/topup-event-publisher';
import { TOPUP_OWNER_TYPE } from '../domain/prepaid-card-topup.ports';
import { toIsoDate } from './prisma-prepaid-card-topup.repository';

const attachmentSelect = {
  id: true,
  kind: true,
  fileName: true,
  contentType: true,
  size: true,
  createdAt: true,
  detachedAt: true,
  uploadedBy: { select: { id: true, name: true } },
} as const;

type AttachmentRow = Prisma.AttachmentGetPayload<{ select: typeof attachmentSelect }>;

function toAttachmentDto(row: AttachmentRow): AttachmentDto {
  return {
    id: row.id,
    kind: row.kind,
    fileName: row.fileName,
    contentType: row.contentType,
    size: row.size,
    uploadedAt: row.createdAt.toISOString(),
    uploadedBy: row.uploadedBy,
  };
}

function money(value: Prisma.Decimal | null): string | null {
  return value === null ? null : value.toFixed(2);
}

@Injectable()
export class PrismaTopupQueries extends TopupQueries {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  access(id: string): Promise<TopupAccess | null> {
    return this.prisma.prepaidCardTopup.findUnique({ where: { id }, select: { requesterId: true, status: true } });
  }

  async detail(id: string): Promise<TopupDetail | null> {
    const row = await this.prisma.prepaidCardTopup.findUnique({
      where: { id },
      include: {
        requester: { select: { id: true, name: true, email: true } },
        expenses: {
          orderBy: { position: 'asc' },
          include: { costCenter: { select: { id: true, code: true, name: true } } },
        },
      },
    });
    if (!row) {
      return null;
    }
    const expenseAttachmentIds = row.expenses.flatMap((expense) => (expense.attachmentId ? [expense.attachmentId] : []));
    const [ownAttachments, expenseAttachments, deciders, duplicates] = await Promise.all([
      this.prisma.attachment.findMany({
        where: { ownerType: TOPUP_OWNER_TYPE, ownerId: id, detachedAt: null },
        select: attachmentSelect,
        orderBy: { id: 'asc' },
      }),
      this.prisma.attachment.findMany({ where: { id: { in: expenseAttachmentIds } }, select: attachmentSelect }),
      this.prisma.user.findMany({
        where: { id: { in: row.expenses.flatMap((expense) => (expense.fiscalDecidedById ? [expense.fiscalDecidedById] : [])) } },
        select: { id: true, name: true },
      }),
      row.status === 'DRAFT'
        ? Promise.resolve([] as DuplicateMatchDto[])
        : this.findDuplicates(
            row.expenses.map((expense) => ({
              supplierDocument: expense.supplierDocument,
              nfNumber: expense.nfNumber,
              nfSeries: expense.nfSeries,
              accessKey: expense.accessKey,
            })),
            id,
          ),
    ]);
    const attachmentById = new Map(expenseAttachments.map((attachment) => [attachment.id, toAttachmentDto(attachment)]));
    const deciderById = new Map(deciders.map((user) => [user.id, user]));
    const duplicatesByIndex = new Map(duplicates.map((match) => [match.index, match.requests]));
    const ofKind = (kind: AttachmentRow['kind']) =>
      ownAttachments.filter((attachment) => attachment.kind === kind).map(toAttachmentDto);
    const expenses: TopupDraftExpenseDto[] = row.expenses.map((expense, index) => ({
      id: expense.id,
      position: expense.position,
      issueDate: toIsoDate(expense.issueDate),
      nfNumber: expense.nfNumber,
      nfSeries: expense.nfSeries,
      holderName: expense.holderName,
      amount: money(expense.amount),
      supplierName: expense.supplierName,
      observation: expense.observation,
      costCenter: expense.costCenter,
      supplierDocument: expense.supplierDocument,
      documentType: expense.documentType,
      accessKey: expense.accessKey,
      category: expense.category,
      description: expense.description,
      attachment: expense.attachmentId ? (attachmentById.get(expense.attachmentId) ?? null) : null,
      accountingAccount: expense.accountingAccount,
      fiscalStatus: expense.fiscalStatus,
      rejectionReason: expense.rejectionReason,
      rejectionDetail: expense.rejectionDetail,
      supplierRegistration: expense.supplierRegistration,
      protheusSupplierCode: expense.protheusSupplierCode,
      protheusSupplierStore: expense.protheusSupplierStore,
      documentTypeConfirmed: expense.documentTypeConfirmed,
      fiscalDecidedBy: expense.fiscalDecidedById ? (deciderById.get(expense.fiscalDecidedById) ?? null) : null,
      fiscalDecidedAt: expense.fiscalDecidedAt?.toISOString() ?? null,
      duplicates: duplicatesByIndex.get(index) ?? [],
    }));
    return {
      id: row.id,
      code: formatTopupCode(row.seq, row.createdAt),
      status: row.status,
      requester: { id: row.requester.id, name: row.requester.name },
      requesterEmail: row.requester.email,
      cardIssuer: row.cardIssuer,
      cardLastDigits: row.cardLastDigits,
      holderName: row.holderName,
      holderEmail: row.holderEmail,
      periodStart: toIsoDate(row.periodStart),
      periodEnd: toIsoDate(row.periodEnd),
      requestedAmount: money(row.requestedAmount),
      requestedAmountJustification: row.requestedAmountJustification,
      observations: row.observations,
      expensesTotal: sumExpenses(expenses).toDecimalString(),
      expenses,
      balanceAttachment: ofKind('SALDO_CARTAO')[0] ?? null,
      statementAttachments: ofKind('EXTRATO'),
      accountingDocument: row.accountingDocument,
      accountingDate: toIsoDate(row.accountingDate),
      accountingNotes: row.accountingNotes,
      returnReason: row.returnReason,
      returnedFrom: row.returnedFrom,
      toppedUpAmount: money(row.toppedUpAmount),
      toppedUpAt: toIsoDate(row.toppedUpAt),
      topupJustification: row.topupJustification,
      receiptAttachments: ofKind('COMPROVANTE_RECARGA'),
      message: await this.latestMessage(id),
      submittedAt: row.submittedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async history(id: string): Promise<TopupHistoryEntryDto[]> {
    const entries = await this.prisma.auditLog.findMany({
      where: { entityType: TOPUP_ENTITY, entityId: id },
      orderBy: { id: 'asc' },
      select: { id: true, action: true, actorId: true, changes: true, comment: true, createdAt: true },
    });
    const actorIds = [...new Set(entries.flatMap((entry) => (entry.actorId ? [entry.actorId] : [])))];
    const actors = await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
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

  async list(filter: TopupListFilter): Promise<CursorPage<TopupSummaryDto>> {
    const and: Prisma.PrepaidCardTopupWhereInput[] = [];
    if (filter.requesterId) {
      and.push({ requesterId: filter.requesterId });
    }
    if (filter.excludeRequesterId) {
      and.push({ requesterId: { not: filter.excludeRequesterId } });
    }
    if (filter.statuses) {
      and.push({ status: { in: filter.statuses } });
    }
    if (filter.hideOthersDraftsOf) {
      and.push({ OR: [{ status: { not: 'DRAFT' } }, { requesterId: filter.hideOthersDraftsOf }] });
    }
    const rows = await this.prisma.prepaidCardTopup.findMany({
      where: { AND: and },
      select: {
        id: true,
        seq: true,
        status: true,
        holderName: true,
        requestedAmount: true,
        createdAt: true,
        updatedAt: true,
        requester: { select: { id: true, name: true } },
      },
      orderBy: { id: 'desc' },
      take: filter.limit + 1,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > filter.limit;
    const items = rows.slice(0, filter.limit);
    const counts = await this.prisma.prepaidCardExpense.groupBy({
      by: ['topupId', 'fiscalStatus'],
      where: { topupId: { in: items.map((item) => item.id) } },
      _count: { _all: true },
    });
    const countOf = (topupId: string, onlyRejected: boolean) =>
      counts
        .filter((count) => count.topupId === topupId && (!onlyRejected || count.fiscalStatus === 'REJECTED'))
        .reduce((total, count) => total + count._count._all, 0);
    return {
      data: items.map((row) => ({
        id: row.id,
        code: formatTopupCode(row.seq, row.createdAt),
        status: row.status,
        requester: row.requester,
        holderName: row.holderName,
        requestedAmount: money(row.requestedAmount),
        expensesCount: countOf(row.id, false),
        rejectedCount: countOf(row.id, true),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      meta: { hasMore, nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null },
    };
  }

  async findDuplicates(notes: DuplicateCheckRequest['notes'], excludeTopupId: string | null): Promise<DuplicateMatchDto[]> {
    const documents = [...new Set(notes.flatMap((note) => (note.supplierDocument && note.nfNumber ? [note.supplierDocument] : [])))];
    const accessKeys = [...new Set(notes.flatMap((note) => (note.accessKey ? [note.accessKey] : [])))];
    if (documents.length === 0 && accessKeys.length === 0) {
      return [];
    }
    const candidates = await this.prisma.prepaidCardExpense.findMany({
      where: {
        OR: [{ supplierDocument: { in: documents } }, { accessKey: { in: accessKeys } }],
        topup: { status: { not: 'CANCELED' }, ...(excludeTopupId ? { id: { not: excludeTopupId } } : {}) },
        // Nota rejeitada pelo Fiscal não conta como lançamento existente.
        fiscalStatus: { not: 'REJECTED' },
      },
      select: {
        supplierDocument: true,
        nfNumber: true,
        nfSeries: true,
        accessKey: true,
        topup: { select: { id: true, seq: true, createdAt: true } },
      },
      take: 1000,
    });
    const requestsByKey = new Map<string, Map<string, { id: string; code: string }>>();
    for (const candidate of candidates) {
      for (const key of noteIdentityKeys(candidate)) {
        const requests = requestsByKey.get(key) ?? new Map<string, { id: string; code: string }>();
        requests.set(candidate.topup.id, { id: candidate.topup.id, code: formatTopupCode(candidate.topup.seq, candidate.topup.createdAt) });
        requestsByKey.set(key, requests);
      }
    }
    return notes.flatMap((note, index) => {
      const matches = new Map<string, { id: string; code: string }>();
      for (const key of noteIdentityKeys(note)) {
        for (const [requestId, request] of requestsByKey.get(key) ?? []) {
          matches.set(requestId, request);
        }
      }
      return matches.size > 0 ? [{ index, requests: [...matches.values()] }] : [];
    });
  }

  async latestMessage(topupId: string): Promise<ScheduledMessageDto | null> {
    const row = await this.prisma.scheduledMessage.findFirst({
      where: { ownerType: TOPUP_OWNER_TYPE, ownerId: topupId },
      orderBy: { id: 'desc' },
    });
    return row
      ? {
          id: row.id,
          status: row.status,
          sendAt: row.sendAt.toISOString(),
          to: row.recipients,
          cc: row.ccRecipients,
          subject: row.subject,
          body: row.body,
          sentAt: row.sentAt?.toISOString() ?? null,
          lastError: row.lastError,
        }
      : null;
  }

  async names(
    costCenterIds: string[],
    attachmentIds: string[],
  ): Promise<{ costCenters: Map<string, string>; attachments: Map<string, string> }> {
    const [costCenters, attachments] = await Promise.all([
      costCenterIds.length
        ? this.prisma.costCenter.findMany({ where: { id: { in: costCenterIds } }, select: { id: true, code: true, name: true } })
        : Promise.resolve([]),
      attachmentIds.length
        ? this.prisma.attachment.findMany({ where: { id: { in: attachmentIds } }, select: { id: true, fileName: true } })
        : Promise.resolve([]),
    ]);
    return {
      costCenters: new Map(costCenters.map((row) => [row.id, `${row.code} — ${row.name}`])),
      attachments: new Map(attachments.map((row) => [row.id, row.fileName])),
    };
  }
}

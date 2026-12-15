import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '@prisma/client';
import type { PrismaTxHost } from '../../../shared/infrastructure/prisma.service';
import type { ExpenseFields, TopupExpenseState, TopupState } from '../domain/prepaid-card-topup';
import { TopupConcurrentModificationError } from '../domain/prepaid-card-topup.errors';
import {
  CreatedTopup,
  PrepaidCardTopupRepository,
  ScheduledMessageRepository,
  ScheduledMessageState,
  StoredTopup,
  TOPUP_OWNER_TYPE,
  TopupReferenceData,
} from '../domain/prepaid-card-topup.ports';

const HEADER_ATTACHMENT_KINDS = ['SALDO_CARTAO', 'EXTRATO', 'COMPROVANTE_RECARGA'] as const;

/** Colunas @db.Date: o Prisma devolve meia-noite UTC; o domínio trabalha com 'AAAA-MM-DD'. */
export function toIsoDate(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function fromIsoDate(value: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function toDecimal(value: string | null): Prisma.Decimal | null {
  return value === null ? null : new Prisma.Decimal(value);
}

function decimalToString(value: Prisma.Decimal | null): string | null {
  return value === null ? null : value.toFixed(2);
}

function expenseColumns(fields: ExpenseFields) {
  return {
    issueDate: fromIsoDate(fields.issueDate),
    nfNumber: fields.nfNumber,
    nfSeries: fields.nfSeries,
    holderName: fields.holderName,
    amount: toDecimal(fields.amount),
    supplierName: fields.supplierName,
    observation: fields.observation,
    costCenterId: fields.costCenterId,
    supplierDocument: fields.supplierDocument,
    documentType: fields.documentType,
    accessKey: fields.accessKey,
    category: fields.category,
    description: fields.description,
    attachmentId: fields.attachmentId,
  };
}

function expenseRowColumns(expense: TopupExpenseState, position: number) {
  const { fiscal } = expense;
  return {
    position,
    ...expenseColumns(expense.fields),
    accountingAccount: expense.accountingAccount,
    fiscalStatus: fiscal.status,
    rejectionReason: fiscal.rejectionReason,
    rejectionDetail: fiscal.rejectionDetail,
    supplierRegistration: fiscal.supplierRegistration,
    protheusSupplierCode: fiscal.protheusSupplierCode,
    protheusSupplierStore: fiscal.protheusSupplierStore,
    documentTypeConfirmed: fiscal.documentTypeConfirmed,
    fiscalDecidedById: fiscal.decidedById,
    fiscalDecidedAt: fiscal.decidedAt,
  };
}

function topupColumns(state: TopupState) {
  const { header, accounting, topup } = state;
  return {
    status: state.status,
    cardIssuer: header.cardIssuer,
    cardLastDigits: header.cardLastDigits,
    holderName: header.holderName,
    holderEmail: header.holderEmail,
    periodStart: fromIsoDate(header.periodStart),
    periodEnd: fromIsoDate(header.periodEnd),
    requestedAmount: toDecimal(header.requestedAmount),
    requestedAmountJustification: header.requestedAmountJustification,
    observations: header.observations,
    accountingDocument: accounting.document,
    accountingDate: fromIsoDate(accounting.date),
    accountingNotes: accounting.notes,
    accountedById: accounting.accountedById,
    accountedAt: accounting.accountedAt,
    returnReason: state.returnReason,
    returnedFrom: state.returnedFrom,
    toppedUpAmount: toDecimal(topup.amount),
    toppedUpAt: fromIsoDate(topup.date),
    topupJustification: topup.justification,
    toppedUpById: topup.byId,
    submittedAt: state.submittedAt,
    completedAt: state.completedAt,
  };
}

@Injectable()
export class PrismaPrepaidCardTopupRepository extends PrepaidCardTopupRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  async findById(id: string): Promise<StoredTopup | null> {
    const row = await this.db.prepaidCardTopup.findUnique({
      where: { id },
      include: { expenses: { orderBy: { position: 'asc' } } },
    });
    if (!row) {
      return null;
    }
    const attachments = await this.db.attachment.findMany({
      where: { ownerType: TOPUP_OWNER_TYPE, ownerId: id, detachedAt: null, kind: { in: [...HEADER_ATTACHMENT_KINDS] } },
      select: { id: true, kind: true },
      orderBy: { id: 'asc' },
    });
    const idsOf = (kind: (typeof HEADER_ATTACHMENT_KINDS)[number]) =>
      attachments.filter((attachment) => attachment.kind === kind).map((attachment) => attachment.id);
    const state: TopupState = {
      id: row.id,
      requesterId: row.requesterId,
      status: row.status,
      header: {
        cardIssuer: row.cardIssuer,
        cardLastDigits: row.cardLastDigits,
        holderName: row.holderName,
        holderEmail: row.holderEmail,
        periodStart: toIsoDate(row.periodStart),
        periodEnd: toIsoDate(row.periodEnd),
        requestedAmount: decimalToString(row.requestedAmount),
        requestedAmountJustification: row.requestedAmountJustification,
        observations: row.observations,
        balanceAttachmentId: idsOf('SALDO_CARTAO')[0] ?? null,
        statementAttachmentIds: idsOf('EXTRATO'),
      },
      expenses: row.expenses.map((expense) => ({
        id: expense.id,
        fields: {
          issueDate: toIsoDate(expense.issueDate),
          nfNumber: expense.nfNumber,
          nfSeries: expense.nfSeries,
          holderName: expense.holderName,
          amount: decimalToString(expense.amount),
          supplierName: expense.supplierName,
          observation: expense.observation,
          costCenterId: expense.costCenterId,
          supplierDocument: expense.supplierDocument,
          documentType: expense.documentType,
          accessKey: expense.accessKey,
          category: expense.category,
          description: expense.description,
          attachmentId: expense.attachmentId,
        },
        accountingAccount: expense.accountingAccount,
        fiscal: {
          status: expense.fiscalStatus,
          rejectionReason: expense.rejectionReason,
          rejectionDetail: expense.rejectionDetail,
          supplierRegistration: expense.supplierRegistration,
          protheusSupplierCode: expense.protheusSupplierCode,
          protheusSupplierStore: expense.protheusSupplierStore,
          documentTypeConfirmed: expense.documentTypeConfirmed,
          decidedById: expense.fiscalDecidedById,
          decidedAt: expense.fiscalDecidedAt,
        },
      })),
      accounting: {
        document: row.accountingDocument,
        date: toIsoDate(row.accountingDate),
        notes: row.accountingNotes,
        accountedById: row.accountedById,
        accountedAt: row.accountedAt,
      },
      returnReason: row.returnReason,
      returnedFrom: row.returnedFrom,
      topup: {
        amount: decimalToString(row.toppedUpAmount),
        date: toIsoDate(row.toppedUpAt),
        justification: row.topupJustification,
        byId: row.toppedUpById,
      },
      receiptAttachmentIds: idsOf('COMPROVANTE_RECARGA'),
      submittedAt: row.submittedAt,
      completedAt: row.completedAt,
      version: row.updatedAt,
    };
    return { state, seq: row.seq, createdAt: row.createdAt };
  }

  async create(state: TopupState): Promise<CreatedTopup> {
    const row = await this.db.prepaidCardTopup.create({
      data: {
        requesterId: state.requesterId,
        ...topupColumns(state),
        expenses: { create: state.expenses.map((expense, position) => expenseRowColumns(expense, position)) },
      },
      select: { id: true, seq: true, createdAt: true },
    });
    return row;
  }

  async save(state: TopupState): Promise<void> {
    if (!state.id || !state.version) {
      throw new Error('Topup must be persisted before save');
    }
    const updated = await this.db.prepaidCardTopup.updateMany({
      where: { id: state.id, updatedAt: state.version },
      data: { ...topupColumns(state), updatedAt: new Date() },
    });
    if (updated.count === 0) {
      throw new TopupConcurrentModificationError();
    }
    const keptIds = state.expenses.flatMap((expense) => (expense.id ? [expense.id] : []));
    await this.db.prepaidCardExpense.deleteMany({ where: { topupId: state.id, id: { notIn: keptIds } } });
    for (const [position, expense] of state.expenses.entries()) {
      if (expense.id) {
        await this.db.prepaidCardExpense.update({ where: { id: expense.id }, data: expenseRowColumns(expense, position) });
      } else {
        await this.db.prepaidCardExpense.create({ data: { topupId: state.id, ...expenseRowColumns(expense, position) } });
      }
    }
  }
}

@Injectable()
export class PrismaTopupReferenceData extends TopupReferenceData {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  async activeCostCenterIds(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) {
      return new Set();
    }
    const rows = await this.db.costCenter.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  async activeCategories(): Promise<Set<string>> {
    const rows = await this.db.lookupOption.findMany({
      where: { type: 'EXPENSE_CATEGORY', isActive: true },
      select: { label: true },
    });
    return new Set(rows.map((row) => row.label));
  }
}

@Injectable()
export class PrismaScheduledMessageRepository extends ScheduledMessageRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  async findLatest(ownerType: string, ownerId: string): Promise<ScheduledMessageState | null> {
    const row = await this.db.scheduledMessage.findFirst({
      where: { ownerType, ownerId },
      orderBy: { id: 'desc' },
    });
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      ownerId: row.ownerId,
      status: row.status,
      sendAt: row.sendAt,
      to: row.recipients,
      cc: row.ccRecipients,
      subject: row.subject,
      body: row.body,
      attachmentIds: row.attachmentIds,
      createdById: row.createdById,
    };
  }

  async create(ownerType: string, message: ScheduledMessageState): Promise<string> {
    const row = await this.db.scheduledMessage.create({
      data: {
        ownerType,
        ownerId: message.ownerId,
        status: message.status,
        sendAt: message.sendAt,
        recipients: message.to,
        ccRecipients: message.cc,
        subject: message.subject,
        body: message.body,
        attachmentIds: message.attachmentIds,
        createdById: message.createdById,
      },
      select: { id: true },
    });
    return row.id;
  }

  async updateIfEditable(message: ScheduledMessageState): Promise<boolean> {
    if (!message.id) {
      return false;
    }
    // O worker muda o status para SENDING ao pegar a mensagem: a partir daí não há mais edição.
    const updated = await this.db.scheduledMessage.updateMany({
      where: { id: message.id, status: { in: ['SCHEDULED', 'FAILED'] } },
      data: {
        status: message.status,
        sendAt: message.sendAt,
        recipients: message.to,
        ccRecipients: message.cc,
        subject: message.subject,
        body: message.body,
        attachmentIds: message.attachmentIds,
        lastError: null,
        attempts: 0,
        lockedUntil: null,
      },
    });
    return updated.count > 0;
  }
}

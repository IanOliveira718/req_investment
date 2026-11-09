import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import {
  AuditEntityType,
  AuditLogDto,
  CursorPage,
  FieldChange,
  ListAuditLogsQuery,
  listAuditLogsQuerySchema,
} from '@reqinv/contracts';
import { PrismaService } from '../../shared/infrastructure/prisma.service';
import { AdminAccess } from '../../shared/presentation/decorators';
import { ZodValidationPipe } from '../../shared/presentation/zod-validation.pipe';

/** Port de leitura da trilha de auditoria. */
export abstract class AuditQueries {
  abstract list(query: ListAuditLogsQuery): Promise<CursorPage<AuditLogDto>>;
}

@Injectable()
export class PrismaAuditQueries extends AuditQueries {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async list(query: ListAuditLogsQuery): Promise<CursorPage<AuditLogDto>> {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.entityId ? { entityId: query.entityId } : {}),
        ...(query.actorId ? { actorId: query.actorId } : {}),
      },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        action: true,
        actorId: true,
        changes: true,
        comment: true,
        createdAt: true,
      },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > query.limit;
    const items = rows.slice(0, query.limit);
    const actorIds = [...new Set(items.flatMap((row) => (row.actorId ? [row.actorId] : [])))];
    const actors = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true },
    });
    const actorById = new Map(actors.map((actor) => [actor.id, actor]));
    return {
      data: items.map((row) => ({
        id: row.id,
        entityType: row.entityType as AuditEntityType,
        entityId: row.entityId,
        action: row.action,
        actor: row.actorId ? (actorById.get(row.actorId) ?? null) : null,
        changes: Array.isArray(row.changes) ? (row.changes as unknown as FieldChange[]) : [],
        comment: row.comment,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: { hasMore, nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null },
    };
  }
}

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly queries: AuditQueries) {}

  @Get()
  @AdminAccess('read')
  list(@Query(new ZodValidationPipe(listAuditLogsQuerySchema)) query: ListAuditLogsQuery): Promise<CursorPage<AuditLogDto>> {
    return this.queries.list(query);
  }
}

@Module({
  controllers: [AuditController],
  providers: [{ provide: AuditQueries, useClass: PrismaAuditQueries }],
})
export class AuditModule {}

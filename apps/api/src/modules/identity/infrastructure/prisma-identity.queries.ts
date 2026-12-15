import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SYSTEM_AREA_KEYS, type CursorPage, type ListUsersQuery, type MeResponse, type SystemAreaKey, type UserDto, type UserOptionDto } from '@reqinv/contracts';
import type { AuthUser } from '../../../shared/application/auth-user';
import { AccessTokenClaims, AuthContextLoader } from '../../../shared/application/security-ports';
import { Clock } from '../../../shared/domain/clock';
import { PrismaService } from '../../../shared/infrastructure/prisma.service';
import { CONTROLADORIA_SYSTEM_KEY } from '../../../shared/domain/controladoria';
import { IdentityQueries } from '../application/identity.queries';
import { User } from '../domain/user';

const CONTROLADORIA_KEY = CONTROLADORIA_SYSTEM_KEY;

function toSystemRoles(systemKeys: Array<string | null>): SystemAreaKey[] {
  return SYSTEM_AREA_KEYS.filter((key) => systemKeys.includes(key));
}

const userDtoSelect = {
  id: true,
  name: true,
  email: true,
  adminRole: true,
  adminRoleExpiresAt: true,
  isActive: true,
  passwordHash: true,
  createdAt: true,
  updatedAt: true,
  memberships: { select: { area: { select: { id: true, name: true } } } },
} satisfies Prisma.UserSelect;

function toUserDto(row: Prisma.UserGetPayload<{ select: typeof userDtoSelect }>): UserDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    adminRole: row.adminRole,
    adminRoleExpiresAt: row.adminRoleExpiresAt?.toISOString() ?? null,
    isActive: row.isActive,
    hasPassword: row.passwordHash !== null,
    areas: row.memberships
      .map((membership) => membership.area)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class PrismaIdentityQueries extends IdentityQueries {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async getMe(userId: string, now: Date): Promise<MeResponse | null> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        adminRole: true,
        adminRoleExpiresAt: true,
        isActive: true,
        memberships: { select: { area: { select: { id: true, name: true, systemKey: true, isActive: true } } } },
      },
    });
    if (!row) {
      return null;
    }
    const user = User.restore({ ...row, areaIds: [] });
    const areas = row.memberships
      .map(({ area }) => area)
      .filter((area) => area.isActive)
      .map((area) => ({ id: area.id, name: area.name, isControladoria: area.systemKey === CONTROLADORIA_KEY }));
    const adminRole = user.effectiveAdminRole(now);
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      adminRole,
      adminRoleExpiresAt: adminRole === 'VIEWER' ? (row.adminRoleExpiresAt?.toISOString() ?? null) : null,
      areas,
      isControladoria: areas.some((area) => area.isControladoria),
      systemRoles: toSystemRoles(row.memberships.filter(({ area }) => area.isActive).map(({ area }) => area.systemKey)),
    };
  }

  async listUsers(query: ListUsersQuery): Promise<CursorPage<UserDto>> {
    const search = query.search?.trim();
    const rows = await this.prisma.user.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      select: userDtoSelect,
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    return {
      data: page.map(toUserDto),
      meta: { hasMore, nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null },
    };
  }

  async getUser(userId: string): Promise<UserDto | null> {
    const row = await this.prisma.user.findUnique({ where: { id: userId }, select: userDtoSelect });
    return row ? toUserDto(row) : null;
  }

  listUserOptions(): Promise<UserOptionDto[]> {
    return this.prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
  }
}

/** Carrega o contexto de autorização a cada requisição (sessão ativa + papéis + áreas). */
@Injectable()
export class PrismaAuthContextLoader extends AuthContextLoader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {
    super();
  }

  async load(claims: AccessTokenClaims): Promise<AuthUser | null> {
    const now = this.clock.now();
    const session = await this.prisma.session.findFirst({
      where: { id: claims.sessionId, userId: claims.userId, revokedAt: null, expiresAt: { gt: now } },
      select: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            passwordHash: true,
            adminRole: true,
            adminRoleExpiresAt: true,
            isActive: true,
            memberships: { where: { area: { isActive: true } }, select: { area: { select: { id: true, systemKey: true } } } },
          },
        },
      },
    });
    if (!session?.user.isActive) {
      return null;
    }
    const { user: row } = session;
    const user = User.restore({ ...row, areaIds: [] });
    return {
      userId: row.id,
      sessionId: claims.sessionId,
      name: row.name,
      adminRole: user.effectiveAdminRole(now),
      areaIds: row.memberships.map(({ area }) => area.id),
      isControladoria: row.memberships.some(({ area }) => area.systemKey === CONTROLADORIA_KEY),
      systemRoles: toSystemRoles(row.memberships.map(({ area }) => area.systemKey)),
    };
  }
}

import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { Prisma } from '@prisma/client';
import type { PrismaTxHost } from '../../../shared/infrastructure/prisma.service';
import { EmailAlreadyInUseError } from '../domain/identity.errors';
import {
  AreaDirectory,
  NewUserData,
  SessionRecord,
  SessionRepository,
  UserRepository,
  UserTokenRepository,
} from '../domain/identity.ports';
import { User } from '../domain/user';

const PRISMA_UNIQUE_VIOLATION = 'P2002';

const userSelect = {
  id: true,
  name: true,
  email: true,
  passwordHash: true,
  adminRole: true,
  adminRoleExpiresAt: true,
  isActive: true,
  memberships: { select: { areaId: true } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toDomain(row: UserRow): User {
  return User.restore({
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    adminRole: row.adminRole,
    adminRoleExpiresAt: row.adminRoleExpiresAt,
    isActive: row.isActive,
    areaIds: row.memberships.map((membership) => membership.areaId),
  });
}

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.db.user.findUnique({ where: { id }, select: userSelect });
    return row ? toDomain(row) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.db.user.findUnique({ where: { email }, select: userSelect });
    return row ? toDomain(row) : null;
  }

  async create(data: NewUserData): Promise<User> {
    try {
      const row = await this.db.user.create({
        data: {
          name: data.name,
          email: data.email,
          adminRole: data.adminRole,
          adminRoleExpiresAt: data.adminRoleExpiresAt,
          memberships: { create: data.areaIds.map((areaId) => ({ areaId })) },
        },
        select: userSelect,
      });
      return toDomain(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === PRISMA_UNIQUE_VIOLATION) {
        throw new EmailAlreadyInUseError();
      }
      throw error;
    }
  }

  async save(user: User): Promise<void> {
    const state = user.snapshot();
    await this.db.user.update({
      where: { id: state.id },
      data: {
        name: state.name,
        passwordHash: state.passwordHash,
        adminRole: state.adminRole,
        adminRoleExpiresAt: state.adminRoleExpiresAt,
        isActive: state.isActive,
      },
    });
    await this.db.areaMember.deleteMany({
      where: { userId: state.id, areaId: { notIn: state.areaIds } },
    });
    if (state.areaIds.length > 0) {
      await this.db.areaMember.createMany({
        data: state.areaIds.map((areaId) => ({ areaId, userId: state.id })),
        skipDuplicates: true,
      });
    }
  }
}

@Injectable()
export class PrismaSessionRepository extends SessionRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  private get db() {
    return (this.txHost as PrismaTxHost).tx;
  }

  private readonly select = {
    id: true,
    userId: true,
    familyId: true,
    expiresAt: true,
    rotatedAt: true,
    revokedAt: true,
  } satisfies Prisma.SessionSelect;

  create(data: { userId: string; familyId: string; refreshTokenHash: string; expiresAt: Date }): Promise<SessionRecord> {
    return this.db.session.create({ data, select: this.select });
  }

  findByRefreshTokenHash(hash: string): Promise<SessionRecord | null> {
    return this.db.session.findUnique({ where: { refreshTokenHash: hash }, select: this.select });
  }

  findById(id: string): Promise<SessionRecord | null> {
    return this.db.session.findUnique({ where: { id }, select: this.select });
  }

  async markRotated(id: string, at: Date): Promise<void> {
    await this.db.session.update({ where: { id }, data: { rotatedAt: at } });
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.db.session.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: at } });
  }

  async revokeAllForUser(userId: string, at: Date, exceptSessionId?: string): Promise<void> {
    const exceptFamilyId = exceptSessionId
      ? (await this.findById(exceptSessionId))?.familyId
      : undefined;
    await this.db.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptFamilyId ? { familyId: { not: exceptFamilyId } } : {}),
      },
      data: { revokedAt: at },
    });
  }
}

@Injectable()
export class PrismaUserTokenRepository extends UserTokenRepository {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  async consume(tokenHash: string, now: Date): Promise<{ userId: string } | null> {
    const db = (this.txHost as PrismaTxHost).tx;
    const token = await db.userToken.findUnique({ where: { tokenHash } });
    if (!token || token.usedAt || token.expiresAt.getTime() <= now.getTime()) {
      return null;
    }
    // updateMany com usedAt=null garante uso único mesmo com requisições concorrentes.
    const { count } = await db.userToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: now },
    });
    if (count === 0) {
      return null;
    }
    // Invalida outros links pendentes do mesmo usuário.
    await db.userToken.updateMany({
      where: { userId: token.userId, usedAt: null },
      data: { usedAt: now },
    });
    return { userId: token.userId };
  }
}

@Injectable()
export class PrismaAreaDirectory extends AreaDirectory {
  constructor(private readonly txHost: TransactionHost) {
    super();
  }

  async findNames(areaIds: readonly string[]): Promise<Map<string, string>> {
    if (areaIds.length === 0) {
      return new Map();
    }
    const rows = await (this.txHost as PrismaTxHost).tx.area.findMany({
      where: { id: { in: [...new Set(areaIds)] } },
      select: { id: true, name: true },
    });
    return new Map(rows.map((row) => [row.id, row.name]));
  }
}

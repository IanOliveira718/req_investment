import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Clock } from '../../../shared/domain/clock';
import { SessionRepository } from '../domain/identity.ports';

@Injectable()
export class LogoutUseCase {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly clock: Clock,
  ) {}

  @Transactional()
  async execute(input: { sessionId: string; userId: string; allDevices: boolean }): Promise<void> {
    const now = this.clock.now();
    if (input.allDevices) {
      await this.sessions.revokeAllForUser(input.userId, now);
      return;
    }
    const session = await this.sessions.findById(input.sessionId);
    if (session) {
      await this.sessions.revokeFamily(session.familyId, now);
    }
  }
}

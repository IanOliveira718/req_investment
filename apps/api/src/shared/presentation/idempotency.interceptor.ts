import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { catchError, from, Observable, of, switchMap, throwError } from 'rxjs';
import { Clock } from '../domain/clock';
import { IdempotencyStore } from '../application/idempotency-store';

const IDEMPOTENCY_HEADER = 'idempotency-key';
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;
const RETENTION_MS = 24 * 60 * 60 * 1000;

/**
 * Exige `Idempotency-Key` e devolve a mesma resposta em reenvios (24h).
 * Evita solicitações duplicadas por duplo clique ou retry de rede.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly store: IdempotencyStore,
    private readonly clock: Clock,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const key = request.headers[IDEMPOTENCY_HEADER];
    const userId = request.authUser?.userId;
    if (typeof key !== 'string' || !KEY_PATTERN.test(key) || !userId) {
      throw new BadRequestException('Header Idempotency-Key ausente ou inválido');
    }
    const requestHash = createHash('sha256').update(JSON.stringify(request.body ?? null)).digest('hex');
    const now = this.clock.now();

    return from(
      this.store.begin({ userId, key, requestHash, now, expiresAt: new Date(now.getTime() + RETENTION_MS) }),
    ).pipe(
      switchMap((outcome) => {
        if (outcome.state === 'replay') {
          response.status(outcome.status);
          return of(outcome.body);
        }
        if (outcome.state === 'mismatch') {
          throw new UnprocessableEntityException('Idempotency-Key já utilizada com outro conteúdo');
        }
        if (outcome.state === 'in-progress') {
          throw new ConflictException('Requisição em processamento. Aguarde.');
        }
        return next.handle().pipe(
          switchMap((body: unknown) =>
            from(this.store.complete({ userId, key, status: response.statusCode, body })).pipe(
              switchMap(() => of(body)),
            ),
          ),
          catchError((error: unknown) =>
            from(this.store.release({ userId, key })).pipe(switchMap(() => throwError(() => error))),
          ),
        );
      }),
    );
  }
}

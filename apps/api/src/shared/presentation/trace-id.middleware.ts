import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { resolveTraceId } from './trace-id';

/** Devolve o traceId ao cliente (suporte usa o mesmo código exibido na tela de erro). */
@Injectable()
export class TraceIdMiddleware implements NestMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    response.setHeader('X-Trace-Id', resolveTraceId(request));
    next();
  }
}

import { trace } from '@opentelemetry/api';
import type { Request } from 'express';

const INVALID_TRACE_ID = '00000000000000000000000000000000';

/** traceId do OpenTelemetry quando ativo; senão, o id da requisição gerado pelo pino-http. */
export function resolveTraceId(request: Request): string {
  const spanTraceId = trace.getActiveSpan()?.spanContext().traceId;
  if (spanTraceId && spanTraceId !== INVALID_TRACE_ID) {
    return spanTraceId;
  }
  return String(request.id ?? '');
}

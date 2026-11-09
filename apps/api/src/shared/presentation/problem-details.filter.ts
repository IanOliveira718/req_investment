import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { ProblemDetails } from '@reqinv/contracts';
import { DomainError, DomainErrorKind } from '../domain/domain-error';
import { RequestValidationException } from './zod-validation.pipe';
import { resolveTraceId } from './trace-id';

const KIND_TO_STATUS: Record<DomainErrorKind, number> = {
  validation: HttpStatus.UNPROCESSABLE_ENTITY,
  'not-found': HttpStatus.NOT_FOUND,
  forbidden: HttpStatus.FORBIDDEN,
  conflict: HttpStatus.CONFLICT,
  unauthorized: HttpStatus.UNAUTHORIZED,
};

const STATUS_TITLES: Record<number, string> = {
  400: 'Requisição inválida',
  401: 'Não autenticado',
  403: 'Acesso negado',
  404: 'Não encontrado',
  409: 'Conflito',
  422: 'Regra de negócio violada',
  428: 'Pré-condição necessária',
  429: 'Muitas requisições',
};
const GENERIC_ERROR_TITLE = 'Erro interno';
const GENERIC_ERROR_DETAIL =
  'Ocorreu um erro inesperado. Informe o código de rastreio ao suporte.';
const PROBLEM_TYPE_BASE = 'https://reqinv.local/problems/';

/**
 * Converte qualquer erro em Problem Details (RFC 9457).
 * 4xx: mensagem útil e segura. 5xx: mensagem genérica + traceId; o erro completo vai só para o log.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const traceId = resolveTraceId(request);
    const problem = this.toProblem(exception, traceId);

    if (problem.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        { err: exception, traceId, method: request.method, route: request.route?.path },
        'unhandled request error',
      );
    }

    response
      .status(problem.status)
      .type('application/problem+json')
      .setHeader('Cache-Control', 'no-store')
      .json(problem);
  }

  private toProblem(exception: unknown, traceId: string): ProblemDetails {
    if (exception instanceof RequestValidationException) {
      return {
        type: `${PROBLEM_TYPE_BASE}validation`,
        title: 'Dados inválidos',
        status: HttpStatus.BAD_REQUEST,
        detail: 'Revise os campos destacados.',
        traceId,
        errors: exception.problems,
      };
    }
    if (exception instanceof DomainError) {
      const status = KIND_TO_STATUS[exception.kind];
      return {
        type: `${PROBLEM_TYPE_BASE}${exception.code}`,
        title: STATUS_TITLES[status] ?? GENERIC_ERROR_TITLE,
        status,
        detail: exception.message,
        traceId,
      };
    }
    if (exception instanceof ThrottlerException) {
      return {
        type: `${PROBLEM_TYPE_BASE}too-many-requests`,
        title: STATUS_TITLES[HttpStatus.TOO_MANY_REQUESTS],
        status: HttpStatus.TOO_MANY_REQUESTS,
        detail: 'Muitas tentativas. Aguarde alguns instantes e tente novamente.',
        traceId,
      };
    }
    if (exception instanceof HttpException && exception.getStatus() < HttpStatus.INTERNAL_SERVER_ERROR) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const detail =
        typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
          ? body.message
          : exception.message;
      return {
        type: `${PROBLEM_TYPE_BASE}http-${status}`,
        title: STATUS_TITLES[status] ?? 'Erro na requisição',
        status,
        detail,
        traceId,
      };
    }
    if (this.isCsrfError(exception)) {
      return {
        type: `${PROBLEM_TYPE_BASE}csrf`,
        title: STATUS_TITLES[HttpStatus.FORBIDDEN],
        status: HttpStatus.FORBIDDEN,
        detail: 'Sessão de segurança expirada. Recarregue a página.',
        traceId,
      };
    }
    return {
      type: `${PROBLEM_TYPE_BASE}internal`,
      title: GENERIC_ERROR_TITLE,
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: GENERIC_ERROR_DETAIL,
      traceId,
    };
  }

  private isCsrfError(exception: unknown): boolean {
    return (
      typeof exception === 'object' &&
      exception !== null &&
      'code' in exception &&
      exception.code === 'EBADCSRFTOKEN'
    );
  }
}

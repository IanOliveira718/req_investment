import { HttpErrorResponse } from '@angular/common/http';
import type { ProblemDetails } from '@reqinv/contracts';

const GENERIC_MESSAGE = 'Não foi possível concluir a operação. Tente novamente.';
const SERVER_ERROR_STATUS = 500;

/** Extrai Problem Details (RFC 9457) de uma resposta de erro, com fallback seguro. */
export function toProblem(error: unknown): ProblemDetails {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null && 'status' in body && 'title' in body) {
      return body as ProblemDetails;
    }
    return {
      type: 'about:blank',
      title: error.status === 0 ? 'Sem conexão' : 'Erro',
      status: error.status,
      detail: error.status === 0 ? 'Verifique sua conexão com a internet.' : GENERIC_MESSAGE,
      traceId: error.headers?.get('X-Trace-Id') ?? undefined,
    };
  }
  return { type: 'about:blank', title: 'Erro', status: SERVER_ERROR_STATUS, detail: GENERIC_MESSAGE };
}

/** Mensagem para exibir ao usuário; 5xx inclui o código de rastreio para o suporte. */
export function problemMessage(error: unknown): string {
  const problem = toProblem(error);
  const detail = problem.detail ?? GENERIC_MESSAGE;
  if (problem.status >= SERVER_ERROR_STATUS && problem.traceId) {
    return `${detail} (código: ${problem.traceId})`;
  }
  return detail;
}

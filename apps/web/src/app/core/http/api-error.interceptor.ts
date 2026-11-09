import { HttpClient, HttpErrorResponse, HttpInterceptorFn, HttpStatusCode } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, Observable, shareReplay, switchMap, throwError } from 'rxjs';
import { ToastService } from '../toast.service';
import { problemMessage } from './problem';

const AUTH_PATHS_WITHOUT_REFRESH = ['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/logout'];
const SERVER_ERROR_STATUS = 500;

/** Refresh compartilhado: várias requisições com 401 simultâneas disparam um único refresh. */
let refreshInFlight: Observable<unknown> | null = null;

/**
 * - 401 → tenta o refresh uma única vez e repete a requisição; se falhar, vai para o login.
 * - 5xx → mensagem genérica com o código de rastreio.
 * (403 é tratado por cada tela: o guard de rota mostra "acesso negado".)
 */
export const apiErrorInterceptor: HttpInterceptorFn = (request, next) => {
  const http = inject(HttpClient);
  const router = inject(Router);
  const toast = inject(ToastService);
  const isAuthCall = AUTH_PATHS_WITHOUT_REFRESH.some((path) => request.url.startsWith(path));

  return next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      if (error.status === HttpStatusCode.Unauthorized && !isAuthCall) {
        refreshInFlight ??= http.post('/api/v1/auth/refresh', null).pipe(
          finalize(() => {
            refreshInFlight = null;
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
        return refreshInFlight.pipe(
          switchMap(() => next(request)),
          catchError((refreshError: unknown) => {
            void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
            return throwError(() => refreshError);
          }),
        );
      }
      if (error.status >= SERVER_ERROR_STATUS || error.status === 0) {
        toast.error(problemMessage(error));
      }
      return throwError(() => error);
    }),
  );
};

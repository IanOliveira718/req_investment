import { ErrorHandler, inject, Injectable } from '@angular/core';
import { ToastService } from './toast.service';

/**
 * Ponto único de envio de erros para a observabilidade (Sentry / OTel Web).
 * Até a integração ser configurada, registra no console do navegador — sem dados pessoais.
 */
export function reportError(error: unknown): void {
  // eslint-disable-next-line no-console -- único ponto de saída até integrar Sentry/OTel Web (ver docs/adr/0004).
  console.error(error);
}

export function reportBootstrapError(error: unknown): void {
  reportError(error);
}

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly toast = inject(ToastService);

  handleError(error: unknown): void {
    reportError(error);
    this.toast.error('Ocorreu um erro inesperado na tela. Recarregue a página e tente novamente.');
  }
}

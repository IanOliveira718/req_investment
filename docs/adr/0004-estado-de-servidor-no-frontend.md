# ADR 0004 — Estado de servidor e observabilidade no frontend

- **Status:** aceito · **Data:** 2026-11-06

## Decisão
- **Uma estratégia:** `resource()` do Angular para leituras ligadas a signals (detalhe, opções de formulário, cadastros) e serviços `data-access` com `HttpClient` + `firstValueFrom` para mutações e listas paginadas por cursor ("Carregar mais").
- Sem NgRx/SignalStore: o único estado global é a sessão (`SessionStore`, signals).
- Formulários: **Signal Forms** (`form`, `[formField]`, `validateStandardSchema`) validando com os schemas Zod de `libs/contracts`.
- Erros não tratados passam por `reportError()` (`core/error-reporting.ts`), hoje no console do navegador.

## Pendência
Integrar `reportError()` e Web Vitals ao Sentry ou OTel Web (Seção 11) quando a ferramenta de observabilidade for definida.

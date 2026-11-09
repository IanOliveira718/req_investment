# ADR 0005 — Redis opcional e integrações externas mockáveis

- **Status:** aceito · **Data:** 2026-11-06

## Contexto
A máquina de desenvolvimento não tem Docker, Postgres nem Redis. O solicitante pediu que toda dependência externa (e-mail, captcha) possa ser desligada por variável de ambiente.

## Decisão
| Dependência | Ligado | Desligado (mock/fallback) |
|---|---|---|
| Postgres (dev) | `docker compose up` | `pnpm db:start` (pacote `embedded-postgres`, porta 5433) |
| Redis | `REDIS_URL=redis://…` → throttler em Redis + BullMQ | vazio → throttler em memória (**1 instância**) e worker processa o outbox direto do Postgres |
| E-mail | `EMAIL_DRIVER=smtp` (Mailpit em dev) | `EMAIL_DRIVER=mock` → HTML gravado em `tmp/emails/` |
| Turnstile | `TURNSTILE_ENABLED=true` + chaves | `false` → guard aprova sem chamar a Cloudflare; widget não é exibido |
| Pwned Passwords | `PWNED_PASSWORDS_ENABLED=true` | `false` → não consulta a API |
| OpenTelemetry | `OTEL_ENABLED=true` | `false` |

Outbox: o relay usa `FOR UPDATE SKIP LOCKED` com *lease*, retry exponencial e dead-letter (`dead_lettered_at`) no modo sem Redis; com Redis, `jobId` = id do evento (sem duplicidade) e jobs falhos ficam no conjunto `failed` do BullMQ.

## Consequências
- ⚠️ Produção com várias instâncias da API **exige** `REDIS_URL` (rate limit compartilhado).
- ⚠️ Produção pública não deve rodar com `TURNSTILE_ENABLED=false`; a API registra um aviso no boot.
- Envio de e-mail é *at-least-once*: uma queda entre o envio e a marcação do evento pode duplicar um e-mail.

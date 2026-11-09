# ADR 0001 — Premissas do projeto e versões da stack

- **Status:** aceito · **Data:** 2026-11-06

## Contexto
O CLAUDE.md (Seção 1) pede que as premissas sejam declaradas antes de codar. Decisões confirmadas com o solicitante em 06/11/2026.

## Decisão
| Tema | Decisão |
|---|---|
| Público | Interno (colaboradores) |
| Tenancy | Single-tenant |
| Renderização | SPA Angular, sem SSR (cookies `SameSite=Strict`) |
| Autenticação | Própria (e-mail + senha), convite por e-mail; SSO pode vir em ADR futuro |
| Topologia | Mesma origem: `app/` e `app/api` (proxy do Angular em dev; Cloudflare/reverse proxy em produção) |
| Hospedagem | Uma região no Brasil, poucas instâncias |

Versões fixadas no lockfile:
- **Angular 22** (Signal Forms estáveis, zoneless), **Nx 24**, **TypeScript 6**.
- **NestJS 11** (e libs da mesma linha: `@nestjs/config@4`, `@nestjs/terminus@11`, `@nestjs/jwt@11`). As versões 12 dessas libs são ESM-only e quebram o Jest em CommonJS.
- **Prisma 6.19** com `prisma-client-js`: a tag `latest` do Prisma estava em release candidate (8.0.0-rc) na data; Prisma 7 exige driver adapters e mudaria o setup inteiro. Atualização via ADR futuro.
- **Zod 4** com locale `pt-BR` configurado em `libs/contracts`.
- **BullMQ 5** usado diretamente (sem `@nestjs/bullmq`), pois a fila é opcional (ADR 0005).

## Consequências
Upgrades major de Nest/Prisma exigem PR dedicado (Renovate com aprovação manual para majors).

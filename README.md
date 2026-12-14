# Portal de Controladoria e Financeiro

Portal de solicitações da Controladoria e do Financeiro. Formulário disponível: **Requisição de Investimento** (aprovação de orçamentos: Controladoria → áreas validadoras em paralelo), com histórico de alterações, auditoria e e-mails a cada movimentação. Identificadores técnicos (`reqinv`, `@reqinv/*`, banco e rotas) mantêm o nome original; ver [ADR 0009](docs/adr/0009-nome-do-portal.md).

Monorepo Nx + pnpm: **Angular 22** (`apps/web`), **NestJS 11** (`apps/api`, `apps/worker`), **PostgreSQL + Prisma**, contratos **Zod** compartilhados (`libs/contracts`) e Value Objects BR (`libs/br-utils`). Arquitetura e regras em [CLAUDE.md](CLAUDE.md); decisões em [docs/adr](docs/adr); brainstorm de telas e e-mails em [docs/brainstorm.md](docs/brainstorm.md).

## Rodando localmente

Pré-requisitos: Node 24+ e pnpm 10 (`npm i -g pnpm@10`). Docker é opcional.

```bash
pnpm install
cp .env.example .env   # preencha JWT_ACCESS_SECRET, CSRF_SECRET e SEED_ADMIN_PASSWORD
```

Banco de dados — escolha **um**:

```bash
pnpm db:start                 # Postgres embutido (sem Docker), porta 5433; deixe rodando
docker compose up -d          # Postgres + Redis + Mailpit (preencha REDIS_URL e EMAIL_DRIVER=smtp se quiser usá-los)
```

**Atalho no Windows:** depois do `pnpm install`, do `.env` e do seed (abaixo), o sistema inteiro liga e desliga com um comando. O `pnpm start` sobe Postgres, migrations pendentes, API, worker e web em segundo plano, com logs em `tmp/logs/`.

```bash
pnpm start
pnpm stop
```

Schema e dados de demonstração:

```bash
pnpm prisma migrate dev
pnpm db:seed
```

Aplicações (um terminal cada):

```bash
pnpm dev:api      # http://localhost:3000/api/v1
pnpm dev:worker   # outbox → e-mails (mock grava em tmp/emails/)
pnpm dev:web      # http://localhost:4200 (proxy /api → 3000)
```

### Usuários de demonstração (seed, senha = `SEED_ADMIN_PASSWORD`)

| E-mail | Papel |
|---|---|
| `admin@example.com` (ou `SEED_ADMIN_EMAIL`) | Admin (edição) |
| `auditoria@example.com` | Admin (visualização, definitivo) |
| `controladoria@example.com` | Responsável da Controladoria |
| `ti@example.com` | Responsável de TI, Regulatórios, Diretoria de Operações, Área de Projetos |
| `seguranca@example.com` | Responsável de Segurança do Trabalho e Qualidade |
| `solicitante@example.com` | Solicitante (Produção) |

### Integrações mockadas por variável de ambiente

| Variável | Mock | Real |
|---|---|---|
| `EMAIL_DRIVER` | `mock` → HTML em `tmp/emails/` | `smtp` (Mailpit: http://localhost:8025) |
| `TURNSTILE_ENABLED` | `false` → captcha ignorado | `true` + `TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET_KEY` |
| `PWNED_PASSWORDS_ENABLED` | `false` | `true` (k-anonymity) |
| `REDIS_URL` | vazio → fila inline e rate limit em memória | `redis://…` → BullMQ + throttler em Redis |
| `OTEL_ENABLED` | `false` | `true` + `OTEL_EXPORTER_OTLP_ENDPOINT` |

## Validação

```bash
pnpm nx run-many -t test       # Jest (API/libs) + Vitest (web)
pnpm nx run-many -t lint       # inclui fronteiras de módulos e camadas
pnpm nx run-many -t build
pnpm smoke:api                 # fluxo HTTP completo contra a stack rodando
```

E2E (Playwright, requer `pnpm exec playwright install`): `E2E_PASSWORD=<senha do seed> pnpm nx e2e web-e2e`.

## Estrutura

```
apps/api      módulos identity, organization, investment-requests, audit, health (domain/application/infrastructure/presentation)
apps/worker   relay do outbox, e-mails (templates + destinatários), expurgos periódicos
apps/web      core (sessão, interceptor, layout), shared (moeda, Sim/Não…), features (auth, requests, approvals, settings)
libs/contracts  schemas Zod e tipos de request/response (fonte única de validação)
libs/br-utils   Money (BRL sem ponto flutuante)
prisma/       schema, migrations e seed de desenvolvimento
```

# ADR 0003 — Fronteira de camadas da API por caminho

- **Status:** aceito · **Data:** 2026-11-06

## Contexto
A Seção 3.1 pede impor `presentation → application → domain` com `@nx/enforce-module-boundaries` e tags por camada. Tags Nx funcionam entre **projetos**; as camadas estão dentro de `apps/api` (estrutura da Seção 3.1).

## Decisão
- Entre projetos: `@nx/enforce-module-boundaries` com tags `scope:*`/`type:*` (apps só dependem de `scope:shared`).
- Dentro da API: `no-restricted-imports` em `apps/api/eslint.config.mjs`:
  - `domain/**` não importa NestJS, Prisma, `infrastructure`, `application` nem `presentation`;
  - `application/**` não importa Prisma, `infrastructure` nem `presentation`.
- Leituras (listas/detalhes) usam *query ports* definidos em `application` e implementados em `infrastructure` (CQRS leve), sem passar pelo aggregate.

## Alternativa
Extrair cada camada de cada módulo para libs Nx. Rejeitado agora pelo custo de manutenção; reavaliar se a API crescer.

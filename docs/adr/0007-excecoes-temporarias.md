# ADR 0007 — Exceções temporárias às diretrizes

- **Status:** aceito (temporário) · **Data:** 2026-11-06

| Regra (CLAUDE.md) | Situação | Plano |
|---|---|---|
| 7.4 — MFA (TOTP) obrigatório para perfis administrativos | **Não implementado** nesta entrega | Próxima fatia: enrolamento TOTP no perfil + verificação no login de admins |
| 12 — Testes de integração com Testcontainers | Não executáveis nesta máquina (sem Docker). Cobertura atual: unitários (domínio, use cases, contratos, componentes) + `pnpm smoke:api` (fluxo HTTP completo contra a stack rodando) | Adicionar suíte Testcontainers rodando no CI |
| 12 — E2E Playwright | Spec criado em `apps/web-e2e`, não executado localmente (navegadores do Playwright não instalados) | Rodar no CI/staging |
| 15 — Husky + lint-staged + Conventional Commits | Não configurado | Adicionar junto com o primeiro PR |
| 6 — OpenAPI gerado dos schemas | Contrato vive em `libs/contracts` (Zod); sem documento OpenAPI publicado | Gerar com `z.toJSONSchema` ou `nestjs-zod` quando houver consumidor externo |

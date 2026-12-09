# ADR 0008 — Correção de vulnerabilidades em dependências

**Status:** aceito · **Data:** 2026-12-09

## Contexto

A análise de segurança apontou 2 vulnerabilidades críticas (`cross-spawn`, `websocket-driver`), além de várias altas e médias, todas em dependências **indiretas** do `pnpm-lock.yaml`. Quase todas vêm de ferramentas de desenvolvimento e build (Nx, Jest, servidor de desenvolvimento do webpack, CLI do Prisma). Só o `multer` roda na API publicada, e o sistema não tem rota de upload.

## Decisão

1. **Remover dependências diretas sem uso:**
   - `@angular-devkit/build-angular`: o front usa `@angular/build`;
   - `webpack-dev-server`: a API e o worker só usam o build do webpack.
2. **Fixar versões corrigidas** das dependências indiretas com `pnpm.overrides` no `package.json`. Cada regra vale só para a faixa vulnerável, para não mexer em cópias que já estão seguras.

| Pacote | Faixa vulnerável → versão aplicada | Quem traz |
|---|---|---|
| cross-spawn | `<7.1.1` → `^7.1.2` | eslint, execa, foreground-child (Jest) |
| deepmerge-ts | `<8` → `^8.0.2` | prisma (`@prisma/config`) |
| effect | `<3.22.1` → `^3.22.6` | prisma (`@prisma/config`) |
| glob | `>=7 <14.0.6` → `^14.0.9` | Jest, test-exclude, rimraf |
| http-proxy-middleware | `4.x <4.2.2` → `^4.2.2` | `@analogjs/vite-plugin-angular` |
| minimatch | `>=7 <11.0.8` → `^11.0.12` | Nx, glob, typescript-eslint |
| multer | `<2.5.0` → `^2.5.0` | `@nestjs/platform-express` (API) |
| terser | `<5.51.3` → `^5.51.4` | `@nx/webpack` |
| test-exclude | `<7` → `^7.0.2` | babel-plugin-istanbul (Jest). Não é vulnerável: a versão 6 quebra com o `glob` 14 ao rodar testes com cobertura |
| undici | `7.x <7.30.1` → `^7.30.5` | nx |
| uuid | `<11.1.1` → `^11.1.1` | sockjs (servidor de dev do `@nx/webpack`) |
| websocket-driver | `<0.8.3` → `^0.8.3` | sockjs (servidor de dev do `@nx/webpack`) |
| ws | `8.x <8.23.0` → `^8.23.1` | jsdom (testes do front) |

3. **Barrar novas vulnerabilidades:**
   - o CI roda `pnpm audit:deps` (nível moderado ou acima) logo após o `pnpm install` e falha se encontrar algo;
   - localmente, rode `pnpm audit:deps` antes de abrir PR;
   - o Renovate continua com `minimumReleaseAge` de 7 dias.

## Consequências

- `pnpm audit` não acusa nenhuma vulnerabilidade. Lint, testes, builds e o smoke da API (25/25) passaram com as versões novas.
- **Overrides que trocam a versão principal (major)** de dependências indiretas: `glob` 7/10/13 → 14, `minimatch` 9/10 → 11, `deepmerge-ts` 7 → 8 e `test-exclude` 6 → 7. Testes, testes com cobertura (`--coverage`), builds e o `prisma generate` passaram.
- **Revisão:** quando Nx, Jest, Prisma ou o `@analogjs` publicarem versões que já tragam as dependências corrigidas, atualize essas ferramentas e remova os overrides correspondentes. Um override esquecido pode segurar uma versão antiga no futuro.
- O NestJS continua em 11.2.8. A versão 11.2.12 também traz o `multer` corrigido, mas a atualização não era necessária, porque o override resolve.

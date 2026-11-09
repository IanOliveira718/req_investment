# ADR 0002 — Representação de dinheiro

- **Status:** aceito · **Data:** 2026-11-06

## Decisão
- Banco: `Decimal(15, 2)` (`@db.Decimal(15, 2)`).
- JSON: string decimal com ponto e até 2 casas (`"1234.56"`), validada por `moneySchema` em `libs/contracts`.
- Cálculos: Value Object `Money` (`libs/br-utils`) com centavos em `BigInt` — nunca `number`/ponto flutuante.
- Exibição: `Money.formatBrl()` / pipe `brl` → `R$ 1.234,56`. O campo de digitação (`app-currency-input`) preenche da direita (centavos).

## Consequências
Front e back compartilham a mesma lógica de formatação e de diferença percentual (orçado × atual).

# ADR 0010 — Formulário de Recarga de Cartão Pré-pago e perfis do portal

- **Status:** aceito · **Data:** 2026-12-15

## Contexto
O portal ganha um segundo formulário, com o fluxo Solicitante → Contábil → Fiscal → Financeiro. A Requisição de Investimento não pode mudar de comportamento: os dados e os LOGs existentes são preservados.

## Decisão
1. Novo módulo `prepaid-card-topups` (API, worker e web), com tabelas próprias: `prepaid_card_topups`, `prepaid_card_expenses` e `scheduled_messages`. Nenhuma tabela, rota ou evento existente foi renomeado. Rotas novas: `/api/v1/prepaid-card-topups` e, no front, `/recargas-cartao`.
2. **Perfis:** usam o controle de acesso existente (participação em áreas). Foram criadas as áreas de sistema `CONTABIL`, `FISCAL` e `FINANCEIRO` (coluna `system_key`), expostas em `MeResponse.systemRoles`.
   - Essas áreas não aparecem nas opções do formulário de investimento.
   - Não podem ser renomeadas nem desativadas.
   - "Administrador" é o `adminRole` já existente.
3. **Segregação:** quem abriu a solicitação não conclui nenhuma etapa dela, mesmo que tenha o perfil (`AccessDeniedError` no domínio).
4. **LOG:** toda ação grava em `audit_logs`, com a mesma tabela e o mesmo formato. Cada registro traz quem, quando, a etapa, a ação, o motivo e os valores antes e depois por campo. O histórico da tela reutiliza o componente da Requisição.
5. **Reenvio:** notas aceitas pelo Fiscal ficam travadas. Só as notas não aceitas voltam a `PENDING` e passam de novo por Contábil e Fiscal.
6. **Duplicidade de nota** (mesmo CNPJ/CPF + número + série, ou mesma chave):
   - dentro da própria solicitação, bloqueia;
   - em outras solicitações, gera apenas um alerta, visível ao solicitante e ao Fiscal.
7. **Importação de .xlsx: adiada.** Por enquanto existe "Colar do Excel" (TSV), sem dependência nova.

## Consequências
- Os membros das novas áreas precisam ser cadastrados em Configurações → Áreas.
- A conta contábil é texto livre. Uma lista controlada exige nova decisão.

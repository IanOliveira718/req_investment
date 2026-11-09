# Glossário (linguagem ubíqua)

Fonte de verdade dos nomes no código. Termo novo → incluir aqui antes de usar.

| Termo de negócio (PT-BR) | Nome no código | Observação |
|---|---|---|
| Solicitação / Requisição de investimento | `InvestmentRequest` | Número exibido: `REQ-AAAA-NNNNNN` (`formatRequestCode`) |
| Controladoria | `Controladoria` (`CONTROLADORIA_SYSTEM_KEY`) | Mantido em PT-BR: área de sistema obrigatória |
| Área | `Area` | Agrupa responsáveis por aprovação e centros de custo |
| Responsável (aprovador) da área | `AreaMember` / `memberIds` | Qualquer responsável decide pela área |
| Diretoria | `Directorate` | |
| Centro de custo | `CostCenter` | |
| Etapa de aprovação | `ApprovalStep` (`stage`: `CONTROLADORIA` \| `AREA`) | |
| Validação (Regulatórios, Diretoria de Operações, Área de Projetos, Segurança, Qualidade, TI) | `ValidationKey` | Chaves em PT-BR maiúsculo: `REGULATORIOS`, `DIRETORIA_OPERACOES`, `AREA_PROJETOS`, `SEGURANCA`, `QUALIDADE`, `TI` |
| Consta Orçamento 2026? | `isInBudget2026` | Define a estrutura do formulário |
| Caracterização do investimento (NÃO) | `items`, `spendEstimate`, `projectEndEstimate`, `justification` | |
| Pedido orçamentário (SIM) | `orders`, `budgetedSpendEstimate`, `currentSpendEstimate`, `observations` | |
| Característica do investimento | `investmentCharacteristic` | Lista auxiliar `INVESTMENT_CHARACTERISTIC` |
| Indicadores de retorno esperado | `returnIndicators` | Lista auxiliar `RETURN_INDICATOR` |
| Descrição do bem | `assetDescription` | Lista auxiliar `ASSET_DESCRIPTION` |
| Descrição do pedido | `orders[].description` | Lista auxiliar `ORDER_DESCRIPTION` |
| Item contábil | `accountingItem` | |
| Projeto novo / Nome do projeto | `isNewProject` / `projectName` | Nome obrigatório quando projeto novo |
| Admin (edição) / Admin (visualização) | `AdminRole.EDITOR` / `AdminRole.VIEWER` | VIEWER pode ser temporário (`adminRoleExpiresAt`) |
| Histórico de alterações | `AuditLog` (`changes: FieldChange[]`) | Trilha de auditoria, separada do log técnico |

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
| Portal de Controladoria e Financeiro | — | Nome do sistema (ADR 0009); cada formulário é um tipo de solicitação |
| Recarga de Cartão Pré-pago (solicitação) | `PrepaidCardTopup` | Número exibido: `RCP-AAAA-NNNNNN` (`formatTopupCode`) |
| Despesa / nota da recarga | `PrepaidCardExpense` | Linha da grade; NF guardada em `nfNumber` + `nfSeries` (exibida "90628-1") |
| Portador do cartão | `holderName` / `holderEmail` | |
| Tipo de documento (NF-e, NFC-e, NFS-e, Recibo, Outro) | `ExpenseDocumentType` (`NFE`, `NFCE`, `NFSE`, `RECIBO`, `OUTRO`) | Chave de acesso (44 dígitos) obrigatória para NF-e/NFC-e |
| Chave de acesso | `accessKey` | Mantido em PT-BR |
| Categoria da despesa | `category` | Lista auxiliar `EXPENSE_CATEGORY` |
| Conta contábil | `accountingAccount` | Informada pelo Contábil |
| Documento / lote Protheus | `accountingDocument` | |
| Código / loja do fornecedor (Protheus) | `protheusSupplierCode` / `protheusSupplierStore` | |
| Áreas de sistema Contábil / Fiscal / Financeiro | `SystemAreaKey` (`CONTABIL`, `FISCAL`, `FINANCEIRO`) | Perfis do portal derivados da participação na área (`systemRoles`) |
| Devolvida ao solicitante | `TopupStatus.RETURNED` | Por Contábil ou por rejeição fiscal (`returnedFrom`) |
| Mensagem agendada | `ScheduledMessage` | Enviada pelo worker; editável/cancelável até o envio |
| Anexo | `Attachment` | Tipo conferido pelo conteúdo (magic bytes) |

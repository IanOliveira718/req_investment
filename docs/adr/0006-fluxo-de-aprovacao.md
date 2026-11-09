# ADR 0006 — Fluxo de aprovação das solicitações

- **Status:** aceito · **Data:** 2026-11-06

## Decisão
1. Toda solicitação começa na **Controladoria** (área de sistema única, `system_key = CONTROLADORIA`, não removível).
2. Qualquer responsável da Controladoria pode **editar** os dados (cada alteração vai para o histórico com antes → depois e o solicitante recebe e-mail), **aprovar** ou **rejeitar**.
3. Após a aprovação da Controladoria, as áreas vinculadas às validações marcadas "Sim" (Regulatórios, Diretoria de Operações, Área de Projetos, Segurança, Qualidade, TI) aprovam **em paralelo**. Qualquer responsável decide pela área.
4. **Qualquer rejeição encerra definitivamente** (comentário obrigatório); etapas pendentes ficam "Encerradas".
5. Sem validações marcadas → aprovada direto após a Controladoria.
6. O solicitante pode **cancelar** enquanto a solicitação está na Controladoria.
7. **Ninguém decide sobre a própria solicitação** (segregação de funções). Se uma área tiver só o solicitante como responsável, um admin precisa incluir outro responsável.
8. Aprovar na Controladoria falha com mensagem clara se uma validação marcada não tiver área ativa com responsável.
9. Concorrência: controle otimista por `updated_at` — duas decisões simultâneas não se sobrescrevem.

## Consequências
Mudar para fluxo sequencial ou "devolver para ajuste" exige alterar o aggregate `InvestmentRequest` e os e-mails.

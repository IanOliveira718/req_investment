# ADR 0009 — Nome do sistema: Portal de Controladoria e Financeiro

- **Status:** aceito · **Data:** 2026-12-14

## Contexto
O sistema deixa de ser exclusivo da Requisição de Investimento e passa a ser um portal com vários tipos de solicitação (o próximo é a Recarga de Cartão Pré-pago). O nome exibido precisa refletir isso, sem quebrar dados, integrações ou links já enviados por e-mail.

## Decisão
1. O nome exibido passa a ser **"Portal de Controladoria e Financeiro"**: título da aba, títulos de rota, marca do topo, tela de login, cabeçalho/rodapé/assunto dos e-mails e remetente (`EMAIL_FROM`).
2. "Requisição de Investimento" continua sendo o nome **do formulário** (títulos das páginas do formulário, textos dos e-mails sobre a solicitação, glossário).
3. **Não são renomeados** (identificadores técnicos): `APP_NAME=reqinv`, `OTEL_SERVICE_NAME`, banco `reqinv`, escopo de pacotes `@reqinv/*`, tabelas e enums, tipos de evento `investment-request.*`, rotas `/solicitacoes` e `/aprovacoes`, código `REQ-AAAA-NNNNNN` e a URL da API no Render. Qualquer mudança nesses itens exige nova ADR e consulta ao responsável.

## Consequências
- O assunto dos e-mails passa a ser `[Portal de Controladoria e Financeiro] REQ-AAAA-NNNNNN — <evento>`. Filtros de caixa de entrada baseados no assunto antigo precisam ser ajustados pelos usuários.
- `EMAIL_FROM` precisa ser atualizado manualmente no ambiente de produção (worker).

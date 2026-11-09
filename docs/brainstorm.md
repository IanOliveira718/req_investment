# Brainstorm — Requisição de Investimento (aprovação de orçamentos)

> Documento de descoberta. Decisões confirmadas viram ADRs em `docs/adr/`.

## 1. Premissas (Seção 1 do CLAUDE.md)

| Pergunta | Premissa adotada |
|---|---|
| Público | Interno (colaboradores) |
| Multi-tenant | Não (single-tenant) |
| SSR / SEO | Não — SPA Angular |
| Autenticação | Própria (e-mail + senha), cookies `HttpOnly` |
| Mobile / terceiros consumindo a API | Não |
| Pagamentos / NF-e / ERP | Não nesta fase |
| Dados pessoais | Nome, e-mail corporativo. Sem dados sensíveis (art. 11) |
| Escala | Dezenas de usuários simultâneos, 1–2 instâncias |

## 2. Perfis e permissões

| Perfil | O que faz |
|---|---|
| **Admin (edição)** | Tudo de um usuário comum + gerenciar usuários, áreas, centros de custo, diretorias e listas auxiliares; ver todas as solicitações e logs |
| **Admin (visualização)** | Vê tudo que o Admin vê, sem editar. Acesso **definitivo** ou **temporário** (data de expiração — após ela, o usuário volta a ser comum automaticamente) |
| **Usuário** | Cria solicitações; aprova quando é responsável de uma área envolvida |

- Qualquer usuário (inclusive admin) pode ser responsável de uma ou mais áreas.
- Ser admin **não** dá poder de aprovar: aprovação depende só de ser responsável da área.

## 3. Áreas e fluxo de aprovação

- **Controladoria** é área de sistema: existe sempre, não pode ser excluída nem renomeada.
- Demais áreas são cadastráveis, com 1+ responsáveis. Cada área pode estar vinculada a uma das validações do formulário: Regulatórios, Diretoria de Operações, Área de Projetos, Segurança, Qualidade, TI.
- Centros de custo pertencem a uma área; diretorias agrupam áreas.

```
Solicitante cria
      │
      ▼
 EM_ANALISE_CONTROLADORIA ──(qualquer membro: editar campos / aprovar / rejeitar)
      │ aprova
      ▼
 EM_APROVACAO_AREAS ── áreas marcadas "Sim" decidem (qualquer responsável decide pela área)
      │ todas aprovam               │ alguma rejeita (comentário obrigatório)
      ▼                             ▼
   APROVADA                     REJEITADA
```

- Sem nenhuma validação marcada → após a Controladoria, vai direto para **APROVADA**.
- Solicitante pode **cancelar** enquanto a solicitação está na Controladoria.
- Toda edição da Controladoria gera log com **antes/depois** por campo.

## 4. Telas

### 4.1 Login
- E-mail, senha, widget Turnstile (mock por variável de ambiente), link "Esqueci minha senha".
- Mensagem genérica "Credenciais inválidas".
- Tela "Definir senha" (link de convite / recuperação, token de uso único).

### 4.2 Layout geral
- Barra superior: nome do sistema, usuário logado, sair.
- Menu lateral (vira menu "hambúrguer" no celular): **Nova solicitação**, **Minhas solicitações**, **Aprovações pendentes** (com contador), **Configurações**.

### 4.3 Nova solicitação
- **Faixa de cabeçalho** horizontal: Diretoria, Área, Centro de Custo (filtrados em cascata), Solicitante (preenchido, somente leitura).
- **Descrição do investimento**: Consta Orçamento 2026? (botões Sim/Não), Característica, Indicadores de retorno (multisseleção), 6 validações Sim/Não (botões).
- **Bloco condicional** troca na hora, sem recarregar:
  - *Não* → Caracterização: até 5 itens (quantidade + descrição), Projeto novo?, Nome do projeto (obrigatório se projeto novo), Item contábil, Estimativa fim do projeto, Estimativa de gasto (R$), Descrição do bem, Justificativa (texto grande).
  - *Sim* → Pedido orçamentário: até 5 linhas (descrição do pedido + detalhamento), Projeto novo?, Nome do projeto, Item contábil, Descrição do bem, Observações (texto grande), Estimativa orçamentária (R$), Estimativa atual (R$) + **diferença calculada** (R$ e %).
- Painel lateral **"Fluxo previsto"**: Controladoria → áreas marcadas "Sim" — o usuário vê quem vai aprovar antes de enviar.
- Validação de obrigatórios com resumo de erros no topo (links para cada campo) e foco no primeiro erro; diálogo de confirmação antes do envio.

### 4.4 Minhas solicitações
- Lista com número (`REQ-2026-000123`), data, área, valor, status (chip colorido) e etapa atual.
- Filtros: status e busca por número. Paginação por cursor ("Carregar mais").
- Tabela no desktop, cartões no celular.

### 4.5 Aprovações pendentes
- Abas **Pendentes** (o que minhas áreas precisam decidir) e **Decididas por mim**.
- Cada linha: número, solicitante, área solicitante, minha área envolvida, valor, há quantos dias aguarda.

### 4.6 Detalhe da solicitação (compartilhada)
- Todos os campos em modo leitura; **linha do tempo** das etapas (quem decidiu, quando, comentário).
- **Histórico de alterações**: cada evento com autor, data e diff campo a campo.
- Ações contextuais: Controladoria → Editar / Aprovar / Rejeitar; responsável de área → Aprovar / Rejeitar (comentário obrigatório para rejeitar); solicitante → Cancelar.

### 4.7 Configurações
- **Meu perfil**: nome, alterar senha, minhas áreas.
- **Usuários** (admin): lista, criar (envia convite), editar perfil admin + expiração, áreas, ativar/desativar, **histórico de alterações do usuário**.
- **Áreas**: criar/editar, responsáveis, validação vinculada; Controladoria fixa.
- **Diretorias e Centros de custo**.
- **Listas auxiliares**: Característica do investimento, Indicadores de retorno, Descrição do bem, Descrição do pedido.
- **Auditoria**: log geral filtrável (entidade, autor).
- Admin de visualização vê tudo isso em modo somente leitura.

## 5. E-mails

Assunto padrão: `[Requisição de Investimento] REQ-2026-000123 — <evento>`.
Corpo: saudação, uma frase sobre o evento, tabela-resumo (Número, Solicitante, Área, Centro de custo, Valor estimado, Status), comentário (se houver), botão **Abrir solicitação**, rodapé "mensagem automática". Nada de senha, token em texto, CPF etc.

| # | Evento | Destinatários | Conteúdo específico |
|---|---|---|---|
| 1 | Solicitação criada | Solicitante | Confirmação + próximo passo (Controladoria) |
| 2 | Solicitação criada | Membros da Controladoria | "Nova solicitação aguardando sua análise" |
| 3 | Controladoria alterou campos | Solicitante | Lista de campos alterados (antes → depois) |
| 4 | Controladoria aprovou | Solicitante | Avançou; áreas que vão validar |
| 5 | Controladoria aprovou | Responsáveis das áreas marcadas | "Ação necessária" |
| 6 | Área aprovou | Solicitante | Progresso (ex.: 2 de 3 áreas) |
| 7 | Rejeitada | Solicitante + Controladoria | Quem rejeitou e o comentário |
| 8 | Aprovação final | Solicitante + Controladoria | Valor final aprovado |
| 9 | Cancelada | Controladoria | Quem cancelou |
| 10 | Convite / recuperação de senha | Usuário | Link de uso único com expiração |

Fase 2 (sugestões): lembrete de pendência há mais de N dias úteis; aviso de acesso admin temporário expirando; resumo diário para aprovadores.

## 6. Integrações externas (mock por variável de ambiente)

| Integração | Variável | Mock |
|---|---|---|
| E-mail | `EMAIL_DRIVER=mock\|smtp` | Grava o HTML em `tmp/emails/` e loga só o ID |
| Turnstile | `TURNSTILE_ENABLED=false` | Guard aprova sem chamar a Cloudflare; widget não é exibido |

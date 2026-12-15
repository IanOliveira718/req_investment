# Inventário de dados pessoais (LGPD)

> Validar bases legais e prazos com o jurídico/DPO antes de produção.

| Dado | Onde | Finalidade | Base legal (proposta) | Retenção (proposta) |
|---|---|---|---|---|
| Nome do colaborador | `users.name`, e-mails, telas | Identificar solicitante e aprovadores | Execução de contrato de trabalho / legítimo interesse (art. 7º, V e IX) | Enquanto ativo + 5 anos (trilha financeira) |
| E-mail corporativo | `users.email` | Login e notificações | Idem | Idem |
| Hash de senha (Argon2id) | `users.password_hash` | Autenticação | Idem | Até desativação |
| Hash de refresh token | `sessions` | Sessão e revogação | Idem | Expurgo 30 dias após expirar (job do worker) |
| Hash de token de convite/recuperação | `user_tokens` | Definir senha | Idem | Expurgo 1 dia após expirar |
| Endereço IP | `audit_logs.ip_address` | Trilha de auditoria ("de onde") | Legítimo interesse / obrigação legal (controles financeiros) | 5 anos (definir) |
| Comentários de aprovação | `approval_steps.comment`, `audit_logs.comment` | Registro da decisão | Legítimo interesse | Junto da solicitação |
| Nome e e-mail do portador do cartão | `prepaid_card_topups.holder_name`, `holder_email`, `prepaid_card_expenses.holder_name` | Identificar o portador e enviar a confirmação da recarga | Execução de contrato de trabalho / legítimo interesse | Junto da solicitação (5 anos — trilha financeira) |
| Final do cartão (4 dígitos) | `prepaid_card_topups.card_last_digits` | Identificar o cartão recarregado | Legítimo interesse | Idem. O número completo **não** é coletado |
| CPF do fornecedor pessoa física | `prepaid_card_expenses.supplier_document` | Validação fiscal da despesa | Obrigação legal (escrituração fiscal, art. 7º, II) | Prazo fiscal (5 anos) |
| Destinatários da mensagem (e-mails) | `scheduled_messages.to`, `cc` | Envio do comprovante de recarga | Legítimo interesse | Junto da solicitação |
| Anexos (prints de saldo/extrato, NFs, comprovantes) | Storage (`attachments.storage_key`) | Comprovação das despesas e da recarga | Obrigação legal / legítimo interesse | Junto da solicitação; anexos órfãos expurgados em 2 dias (worker) |

Não há dados sensíveis (art. 11) nem de menores (art. 14). CPF só é coletado como documento de fornecedor pessoa física na Recarga de Cartão Pré-pago (mascarado em logs).

## Controles
- Logs técnicos com *redaction* (`email`, `password`, `token`, `cookie`, `authorization`, `cpf`, `cnpj`, `telefone`, `holderEmail`, `supplierDocument`, `to`, `cc`); identificação por ID interno.
- E-mails mock (`tmp/emails/`) contêm nome/e-mail: somente desenvolvimento, pasta ignorada no Git.
- Direitos do titular (art. 18): acesso/correção via Configurações → Usuários (admin) e Meu perfil. **Pendente:** caso de uso de exportação e anonimização de usuário desligado.

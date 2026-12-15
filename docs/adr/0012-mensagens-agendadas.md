# ADR 0012 — Mensagens agendadas da recarga

- **Status:** aceito · **Data:** 2026-12-15

## Contexto
Ao registrar a recarga, o Financeiro agenda uma mensagem para o solicitante e o portador, com cópia opcional e os comprovantes anexados. A mensagem pode ser editada ou cancelada até o envio. O envio precisa ficar no LOG, e uma falha avisa o Financeiro.

## Decisão
1. A tabela `scheduled_messages` guarda a mensagem: status `SCHEDULED`, `SENDING`, `SENT`, `FAILED` ou `CANCELED`; data/hora de envio; destinatários; assunto; corpo.
2. **Envio pelo worker** (Seção 4: jobs só no worker):
   - varredura periódica (`SCHEDULED_MESSAGE_POLL_INTERVAL_MS`);
   - claim com `FOR UPDATE SKIP LOCKED` e *lease*, seguro com mais de uma instância;
   - até 3 tentativas.
3. **Sucesso:** a mensagem vira `SENT` e a solicitação, `COMPLETED`, com LOG e notificação ao solicitante, na mesma transação.
4. **Falha definitiva:** a mensagem vira `FAILED`, com LOG e e-mail ao Financeiro, que pode reagendá-la.
5. **Edição e cancelamento:** só enquanto `SCHEDULED` ou `FAILED`, com concorrência otimista; cada alteração gera LOG com antes e depois.
6. **Destinatários:** opcionalmente restritos a domínios (`TOPUP_MESSAGE_ALLOWED_DOMAINS`).

## Consequências
- O horário de envio tem a granularidade do intervalo de varredura (15 s por padrão).
- Um BullMQ *delayed job* seria uma alternativa, mas exigiria sincronizar edição e cancelamento com a fila. A tabela mantém uma única fonte de verdade.

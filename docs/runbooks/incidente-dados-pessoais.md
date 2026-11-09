# Runbook — Incidente com dados pessoais

1. **Conter:** revogar sessões (`UPDATE sessions SET revoked_at = now() WHERE revoked_at IS NULL;`), rotacionar `JWT_ACCESS_SECRET` e `CSRF_SECRET` no secret manager e reiniciar a API.
2. **Preservar evidências:** exportar `audit_logs` do período e os logs da plataforma de observabilidade (buscar pelo `traceId`).
3. **Avaliar:** quais dados (ver `docs/dados-pessoais.md`), quantos titulares, risco relevante?
4. **Comunicar:** DPO e jurídico imediatamente. Comunicação à ANPD e aos titulares conforme a Resolução CD/ANPD nº 15/2024 (prazo a validar com o jurídico/DPO).
5. **Corrigir e registrar:** causa raiz, teste que reproduz, ADR se houver mudança de arquitetura.

# Runbook — E-mails não estão saindo

1. Ver eventos pendentes: `SELECT type, attempts, last_error FROM outbox_events WHERE processed_at IS NULL ORDER BY created_at;`
2. Eventos em dead-letter: `dead_lettered_at IS NOT NULL`. Após corrigir a causa: `UPDATE outbox_events SET dead_lettered_at = NULL, attempts = 0, next_attempt_at = now() WHERE id = '<id>';`
3. Com Redis: jobs falhos no conjunto `failed` da fila `notifications` (reprocessar pelo painel do BullMQ).
4. Conferir `EMAIL_DRIVER`, `SMTP_*` e se o worker está rodando (`/health` não se aplica ao worker; ver logs `outbox relay started`).

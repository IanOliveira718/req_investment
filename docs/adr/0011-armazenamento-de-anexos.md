# ADR 0011 — Armazenamento de anexos

- **Status:** aceito para desenvolvimento · **pendente** para produção · **Data:** 2026-12-15

## Contexto
A recarga exige anexos: print do saldo, prints do extrato, NF por linha e comprovantes de recarga. A Seção 7.8 pede três coisas: validação do tipo pelo conteúdo, nome aleatório e object storage com URL pré-assinada.

## Decisão
1. **Upload pela API:**
   - corpo binário (`application/octet-stream`), limite de 10 MB;
   - tipo detectado por *magic bytes*: PDF, PNG, JPEG ou XML de NF-e;
   - chave aleatória `AAAA/MM/uuid` e hash SHA-256 registrados em `attachments`.
2. **Vínculo:** o anexo nasce sem dono e é vinculado ao salvar o formulário. O download passa por autorização por tipo de dono (`AttachmentAccessRegistry`). Anexos órfãos são expurgados pelo worker após 2 dias.
3. **Driver atual:** `STORAGE_DRIVER=local` (disco em `STORAGE_LOCAL_DIR`).

## Pendências (produção)
- O disco do Render é efêmero, e a API e o worker são processos distintos: o worker precisa ler os comprovantes para anexá-los ao e-mail. **Antes de produção:** implementar o driver S3/R2 atrás do port `FileStorage`, com download por URL pré-assinada.
- Limites (tamanho e quantidade) a confirmar com o negócio.

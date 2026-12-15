-- CreateEnum
CREATE TYPE "prepaid_card_topup_status" AS ENUM ('DRAFT', 'PENDING_ACCOUNTING', 'PENDING_FISCAL', 'RETURNED', 'PENDING_TOPUP', 'TOPUP_SCHEDULED', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "topup_return_origin" AS ENUM ('ACCOUNTING', 'FISCAL');

-- CreateEnum
CREATE TYPE "expense_fiscal_status" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "expense_document_type" AS ENUM ('NFE', 'NFCE', 'NFSE', 'RECIBO', 'OUTRO');

-- CreateEnum
CREATE TYPE "fiscal_rejection_reason" AS ENUM ('ILLEGIBLE', 'WRONG_TAKER', 'INVALID_OR_CANCELED', 'AMOUNT_OR_DATE_MISMATCH', 'NOT_ALLOWED_BY_POLICY', 'DUPLICATE', 'OTHER');

-- CreateEnum
CREATE TYPE "supplier_registration" AS ENUM ('ALREADY_REGISTERED', 'REGISTERED_NOW');

-- CreateEnum
CREATE TYPE "attachment_kind" AS ENUM ('NOTA_FISCAL', 'SALDO_CARTAO', 'EXTRATO', 'COMPROVANTE_RECARGA');

-- CreateEnum
CREATE TYPE "scheduled_message_status" AS ENUM ('SCHEDULED', 'SENDING', 'SENT', 'FAILED', 'CANCELED');

-- AlterEnum
ALTER TYPE "lookup_type" ADD VALUE 'EXPENSE_CATEGORY';

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "kind" "attachment_kind" NOT NULL,
    "owner_type" VARCHAR(40),
    "owner_id" UUID,
    "storage_key" VARCHAR(200) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "content_type" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detached_at" TIMESTAMPTZ(3),

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prepaid_card_topups" (
    "id" UUID NOT NULL,
    "seq" SERIAL NOT NULL,
    "status" "prepaid_card_topup_status" NOT NULL DEFAULT 'DRAFT',
    "requester_id" UUID NOT NULL,
    "card_issuer" VARCHAR(60),
    "card_last_digits" CHAR(4),
    "holder_name" VARCHAR(120),
    "holder_email" VARCHAR(254),
    "period_start" DATE,
    "period_end" DATE,
    "requested_amount" DECIMAL(15,2),
    "requested_amount_justification" TEXT,
    "observations" TEXT,
    "accounting_document" VARCHAR(40),
    "accounting_date" DATE,
    "accounting_notes" TEXT,
    "accounted_by_id" UUID,
    "accounted_at" TIMESTAMPTZ(3),
    "return_reason" TEXT,
    "returned_from" "topup_return_origin",
    "topped_up_amount" DECIMAL(15,2),
    "topped_up_at" DATE,
    "topup_justification" TEXT,
    "topped_up_by_id" UUID,
    "submitted_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "prepaid_card_topups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prepaid_card_expenses" (
    "id" UUID NOT NULL,
    "topup_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "issue_date" DATE,
    "nf_number" VARCHAR(20),
    "nf_series" VARCHAR(5),
    "holder_name" VARCHAR(120),
    "amount" DECIMAL(15,2),
    "supplier_name" VARCHAR(160),
    "observation" VARCHAR(500),
    "cost_center_id" UUID,
    "supplier_document" VARCHAR(14),
    "document_type" "expense_document_type",
    "access_key" CHAR(44),
    "category" VARCHAR(160),
    "description" VARCHAR(500),
    "attachment_id" UUID,
    "accounting_account" VARCHAR(40),
    "fiscal_status" "expense_fiscal_status" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" "fiscal_rejection_reason",
    "rejection_detail" VARCHAR(500),
    "supplier_registration" "supplier_registration",
    "protheus_supplier_code" VARCHAR(20),
    "protheus_supplier_store" VARCHAR(10),
    "document_type_confirmed" "expense_document_type",
    "fiscal_decided_by_id" UUID,
    "fiscal_decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "prepaid_card_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduled_messages" (
    "id" UUID NOT NULL,
    "owner_type" VARCHAR(40) NOT NULL,
    "owner_id" UUID NOT NULL,
    "status" "scheduled_message_status" NOT NULL DEFAULT 'SCHEDULED',
    "send_at" TIMESTAMPTZ(3) NOT NULL,
    "recipients" TEXT[],
    "cc_recipients" TEXT[],
    "subject" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "attachment_ids" UUID[],
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "scheduled_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attachments_storage_key_key" ON "attachments"("storage_key");

-- CreateIndex
CREATE INDEX "attachments_owner_type_owner_id_idx" ON "attachments"("owner_type", "owner_id");

-- CreateIndex
CREATE INDEX "attachments_uploaded_by_id_created_at_idx" ON "attachments"("uploaded_by_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "prepaid_card_topups_seq_key" ON "prepaid_card_topups"("seq");

-- CreateIndex
CREATE INDEX "prepaid_card_topups_requester_id_id_idx" ON "prepaid_card_topups"("requester_id", "id");

-- CreateIndex
CREATE INDEX "prepaid_card_topups_status_id_idx" ON "prepaid_card_topups"("status", "id");

-- CreateIndex
CREATE INDEX "prepaid_card_expenses_topup_id_position_idx" ON "prepaid_card_expenses"("topup_id", "position");

-- CreateIndex
CREATE INDEX "prepaid_card_expenses_supplier_document_nf_number_idx" ON "prepaid_card_expenses"("supplier_document", "nf_number");

-- CreateIndex
CREATE INDEX "prepaid_card_expenses_access_key_idx" ON "prepaid_card_expenses"("access_key");

-- CreateIndex
CREATE INDEX "prepaid_card_expenses_cost_center_id_idx" ON "prepaid_card_expenses"("cost_center_id");

-- CreateIndex
CREATE INDEX "scheduled_messages_status_send_at_idx" ON "scheduled_messages"("status", "send_at");

-- CreateIndex
CREATE INDEX "scheduled_messages_owner_type_owner_id_idx" ON "scheduled_messages"("owner_type", "owner_id");

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prepaid_card_topups" ADD CONSTRAINT "prepaid_card_topups_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prepaid_card_expenses" ADD CONSTRAINT "prepaid_card_expenses_topup_id_fkey" FOREIGN KEY ("topup_id") REFERENCES "prepaid_card_topups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prepaid_card_expenses" ADD CONSTRAINT "prepaid_card_expenses_cost_center_id_fkey" FOREIGN KEY ("cost_center_id") REFERENCES "cost_centers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Dados: áreas de sistema do fluxo de recarga de cartão pré-pago (Contábil, Fiscal, Financeiro).
-- Se já existir uma área com o mesmo nome e sem chave de sistema, ela passa a ser a área de sistema
-- (preserva membros já cadastrados). As categorias de despesa ficam no seed/cadastro de listas:
-- o valor novo do enum lookup_type não pode ser usado na mesma transação em que foi criado.
INSERT INTO "areas" ("id", "name", "system_key", "is_active", "created_at", "updated_at")
VALUES
    ('019b2000-0000-7000-8000-00000000c001', 'Contábil', 'CONTABIL', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('019b2000-0000-7000-8000-00000000c002', 'Fiscal', 'FISCAL', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('019b2000-0000-7000-8000-00000000c003', 'Financeiro', 'FINANCEIRO', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO UPDATE
    SET "system_key" = EXCLUDED."system_key", "updated_at" = CURRENT_TIMESTAMP
    WHERE "areas"."system_key" IS NULL;

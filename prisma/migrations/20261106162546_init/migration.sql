-- CreateEnum
CREATE TYPE "admin_role" AS ENUM ('NONE', 'EDITOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "validation_key" AS ENUM ('REGULATORIOS', 'DIRETORIA_OPERACOES', 'AREA_PROJETOS', 'SEGURANCA', 'QUALIDADE', 'TI');

-- CreateEnum
CREATE TYPE "investment_request_status" AS ENUM ('PENDING_CONTROLADORIA', 'PENDING_AREAS', 'APPROVED', 'REJECTED', 'CANCELED');

-- CreateEnum
CREATE TYPE "approval_stage" AS ENUM ('CONTROLADORIA', 'AREA');

-- CreateEnum
CREATE TYPE "approval_step_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELED');

-- CreateEnum
CREATE TYPE "user_token_purpose" AS ENUM ('INVITE', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "lookup_type" AS ENUM ('INVESTMENT_CHARACTERISTIC', 'RETURN_INDICATOR', 'ASSET_DESCRIPTION', 'ORDER_DESCRIPTION');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT,
    "admin_role" "admin_role" NOT NULL DEFAULT 'NONE',
    "admin_role_expires_at" TIMESTAMPTZ(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "rotated_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "user_token_purpose" NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "directorates" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "directorates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "areas" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "system_key" VARCHAR(40),
    "validation_key" "validation_key",
    "directorate_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "area_members" (
    "area_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "area_members_pkey" PRIMARY KEY ("area_id","user_id")
);

-- CreateTable
CREATE TABLE "cost_centers" (
    "id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "area_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cost_centers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lookup_options" (
    "id" UUID NOT NULL,
    "type" "lookup_type" NOT NULL,
    "label" VARCHAR(160) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lookup_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "investment_requests" (
    "id" UUID NOT NULL,
    "seq" SERIAL NOT NULL,
    "status" "investment_request_status" NOT NULL DEFAULT 'PENDING_CONTROLADORIA',
    "requester_id" UUID NOT NULL,
    "directorate_id" UUID NOT NULL,
    "area_id" UUID NOT NULL,
    "cost_center_id" UUID NOT NULL,
    "is_in_budget_2026" BOOLEAN NOT NULL,
    "investment_characteristic" VARCHAR(160) NOT NULL,
    "return_indicators" TEXT[],
    "required_validations" "validation_key"[],
    "is_new_project" BOOLEAN NOT NULL,
    "project_name" VARCHAR(160),
    "accounting_item" VARCHAR(40) NOT NULL,
    "asset_description" VARCHAR(160) NOT NULL,
    "project_end_estimate" DATE,
    "spend_estimate" DECIMAL(15,2),
    "justification" TEXT,
    "observations" TEXT,
    "budgeted_spend_estimate" DECIMAL(15,2),
    "current_spend_estimate" DECIMAL(15,2),
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "investment_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "investment_request_items" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "quantity" INTEGER,
    "description" VARCHAR(500) NOT NULL,
    "detail" TEXT,

    CONSTRAINT "investment_request_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_steps" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "area_id" UUID NOT NULL,
    "stage" "approval_stage" NOT NULL,
    "status" "approval_step_status" NOT NULL DEFAULT 'PENDING',
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "approval_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" UUID NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "actor_id" UUID,
    "changes" JSONB,
    "comment" TEXT,
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "type" VARCHAR(80) NOT NULL,
    "payload" JSONB NOT NULL,
    "traceparent" VARCHAR(64),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "processed_at" TIMESTAMPTZ(3),
    "dead_lettered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "response_status" INTEGER,
    "response_body" JSONB,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_token_hash_key" ON "sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_family_id_idx" ON "sessions"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_tokens_token_hash_key" ON "user_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "user_tokens_user_id_idx" ON "user_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "directorates_name_key" ON "directorates"("name");

-- CreateIndex
CREATE UNIQUE INDEX "areas_name_key" ON "areas"("name");

-- CreateIndex
CREATE UNIQUE INDEX "areas_system_key_key" ON "areas"("system_key");

-- CreateIndex
CREATE UNIQUE INDEX "areas_validation_key_key" ON "areas"("validation_key");

-- CreateIndex
CREATE INDEX "areas_directorate_id_idx" ON "areas"("directorate_id");

-- CreateIndex
CREATE INDEX "area_members_user_id_idx" ON "area_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "cost_centers_code_key" ON "cost_centers"("code");

-- CreateIndex
CREATE INDEX "cost_centers_area_id_idx" ON "cost_centers"("area_id");

-- CreateIndex
CREATE UNIQUE INDEX "lookup_options_type_label_key" ON "lookup_options"("type", "label");

-- CreateIndex
CREATE UNIQUE INDEX "investment_requests_seq_key" ON "investment_requests"("seq");

-- CreateIndex
CREATE INDEX "investment_requests_requester_id_id_idx" ON "investment_requests"("requester_id", "id");

-- CreateIndex
CREATE INDEX "investment_requests_status_idx" ON "investment_requests"("status");

-- CreateIndex
CREATE INDEX "investment_requests_area_id_idx" ON "investment_requests"("area_id");

-- CreateIndex
CREATE INDEX "investment_requests_cost_center_id_idx" ON "investment_requests"("cost_center_id");

-- CreateIndex
CREATE INDEX "investment_requests_directorate_id_idx" ON "investment_requests"("directorate_id");

-- CreateIndex
CREATE UNIQUE INDEX "investment_request_items_request_id_position_key" ON "investment_request_items"("request_id", "position");

-- CreateIndex
CREATE INDEX "approval_steps_area_id_status_idx" ON "approval_steps"("area_id", "status");

-- CreateIndex
CREATE INDEX "approval_steps_decided_by_id_idx" ON "approval_steps"("decided_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_steps_request_id_area_id_key" ON "approval_steps"("request_id", "area_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_id_idx" ON "audit_logs"("entity_type", "entity_id", "id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "outbox_events_processed_at_dead_lettered_at_next_attempt_at_idx" ON "outbox_events"("processed_at", "dead_lettered_at", "next_attempt_at");

-- CreateIndex
CREATE INDEX "idempotency_records_expires_at_idx" ON "idempotency_records"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_user_id_key_key" ON "idempotency_records"("user_id", "key");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_tokens" ADD CONSTRAINT "user_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "areas" ADD CONSTRAINT "areas_directorate_id_fkey" FOREIGN KEY ("directorate_id") REFERENCES "directorates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "area_members" ADD CONSTRAINT "area_members_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "area_members" ADD CONSTRAINT "area_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_centers" ADD CONSTRAINT "cost_centers_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_requests" ADD CONSTRAINT "investment_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_requests" ADD CONSTRAINT "investment_requests_directorate_id_fkey" FOREIGN KEY ("directorate_id") REFERENCES "directorates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_requests" ADD CONSTRAINT "investment_requests_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_requests" ADD CONSTRAINT "investment_requests_cost_center_id_fkey" FOREIGN KEY ("cost_center_id") REFERENCES "cost_centers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_request_items" ADD CONSTRAINT "investment_request_items_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "investment_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "investment_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

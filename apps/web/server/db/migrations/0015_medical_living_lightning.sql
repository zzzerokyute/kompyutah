ALTER TABLE "vault_spend_log" ADD COLUMN "status" text DEFAULT 'reserved' NOT NULL;--> statement-breakpoint
ALTER TABLE "vault_spend_log" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "vault_spend_log" ADD COLUMN "request_hash" text;--> statement-breakpoint
CREATE UNIQUE INDEX "vault_spend_log_item_key_uidx" ON "vault_spend_log" USING btree ("item_id","idempotency_key");--> statement-breakpoint
UPDATE "vault_spend_log" SET "status" = 'sent' WHERE "tx_hash" IS NOT NULL;
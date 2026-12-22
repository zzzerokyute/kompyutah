CREATE TABLE "vault_item" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"hints" text,
	"access_policy" text DEFAULT 'auto' NOT NULL,
	"env_name" text,
	"meta_json" jsonb NOT NULL,
	"secret_ciphertext" text NOT NULL,
	"secret_iv" text NOT NULL,
	"secret_tag" text NOT NULL,
	"wrapped_dek" text NOT NULL,
	"kek_id" text NOT NULL,
	"last_used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vault_spend_log" (
	"id" text PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"user_id" text NOT NULL,
	"chain_id" integer NOT NULL,
	"to_address" text NOT NULL,
	"value_wei" text NOT NULL,
	"tx_hash" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vault_item" ADD CONSTRAINT "vault_item_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_spend_log" ADD CONSTRAINT "vault_spend_log_item_id_vault_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."vault_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_spend_log" ADD CONSTRAINT "vault_spend_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vault_item_userId_idx" ON "vault_item" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "vault_item_userId_kind_idx" ON "vault_item" USING btree ("user_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "vault_item_user_env_name_uidx" ON "vault_item" USING btree ("user_id","env_name") WHERE kind = 'env_secret' AND env_name IS NOT NULL;--> statement-breakpoint
CREATE INDEX "vault_spend_log_item_created_idx" ON "vault_spend_log" USING btree ("item_id","created_at");
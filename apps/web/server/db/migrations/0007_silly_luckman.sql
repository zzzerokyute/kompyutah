CREATE TABLE "host" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_url" text NOT NULL,
	"vnc_host" text NOT NULL,
	"max_running" integer NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "desktop" ADD COLUMN "host_id" text;--> statement-breakpoint
ALTER TABLE "desktop" ADD CONSTRAINT "desktop_host_id_host_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."host"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "host" ("id", "agent_url", "vnc_host", "max_running")
VALUES ('local', 'http://127.0.0.1', '127.0.0.1', 7)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
UPDATE "desktop" SET "host_id" = 'local' WHERE "host_id" IS NULL;
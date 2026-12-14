ALTER TABLE "service_order_public_access_token" ADD COLUMN IF NOT EXISTS "code_hash" text;--> statement-breakpoint
ALTER TABLE "service_order_public_access_token" ADD COLUMN IF NOT EXISTS "revoked_reason" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "service_order_public_access_token_code_hash_uidx" ON "service_order_public_access_token" USING btree ("code_hash");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "public_code_redeem_throttle" (
	"id" serial PRIMARY KEY NOT NULL,
	"ip_hash" text NOT NULL,
	"window_starts_at" timestamp NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "public_code_redeem_throttle_ip_window_uidx" ON "public_code_redeem_throttle" USING btree ("ip_hash","window_starts_at");

SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization_api_key" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;
--> statement-breakpoint
ALTER TABLE "organization_api_key" ADD COLUMN IF NOT EXISTS "allowed_ips" jsonb;

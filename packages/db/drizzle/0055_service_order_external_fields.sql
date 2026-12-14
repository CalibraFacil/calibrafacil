ALTER TABLE "service_order" ADD COLUMN IF NOT EXISTS "is_external_service" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "service_order" ADD COLUMN IF NOT EXISTS "service_started_at" timestamp;

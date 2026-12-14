ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "calibration_interval_months" integer;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "interval_set_by" text;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "interval_set_at" timestamp;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "interval_set_by_user_id" text;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "interval_rationale" text;--> statement-breakpoint
ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "as_found_conformity" text;--> statement-breakpoint
ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "as_found_margins" jsonb;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "asset" ADD CONSTRAINT "asset_interval_set_by_user_id_user_id_fk" FOREIGN KEY ("interval_set_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;

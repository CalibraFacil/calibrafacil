ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "onsite_address" jsonb;--> statement-breakpoint
ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "preferred_visit_date" timestamp with time zone;

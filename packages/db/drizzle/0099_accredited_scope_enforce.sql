ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "scope_enforcement_mode" text DEFAULT 'warn' NOT NULL;--> statement-breakpoint
ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "scope_override_justification" text;--> statement-breakpoint
ALTER TABLE "accredited_scope_line_audit_log" ALTER COLUMN "scope_line_id" DROP NOT NULL;

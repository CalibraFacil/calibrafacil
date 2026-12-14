ALTER TABLE "issued_certificate_snapshot"
  DROP CONSTRAINT IF EXISTS "issued_certificate_snapshot_template_id_certificate_template_id";--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot"
  DROP CONSTRAINT IF EXISTS "issued_certificate_snapshot_template_version_id_certificate_tem";--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot"
  ALTER COLUMN "template_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot"
  ALTER COLUMN "template_version_id" DROP NOT NULL;--> statement-breakpoint

ALTER TABLE "issued_certificate_snapshot"
  ADD COLUMN IF NOT EXISTS "render_pipeline" text DEFAULT 'XLSX_LEGACY' NOT NULL;--> statement-breakpoint

DROP TABLE IF EXISTS "certificate_template_preview";--> statement-breakpoint

DROP INDEX IF EXISTS "method_certificate_template_id_idx";--> statement-breakpoint
ALTER TABLE "calibration_method"
  DROP COLUMN IF EXISTS "certificate_template_id";--> statement-breakpoint

DROP INDEX IF EXISTS "job_certificate_template_id_idx";--> statement-breakpoint
ALTER TABLE "calibration_job"
  DROP COLUMN IF EXISTS "certificate_template_id";

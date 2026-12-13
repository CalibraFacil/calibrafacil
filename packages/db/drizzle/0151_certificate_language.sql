SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization"
  ADD COLUMN IF NOT EXISTS "certificate_language" text NOT NULL DEFAULT 'pt-BR';
--> statement-breakpoint
ALTER TABLE "customer"
  ADD COLUMN IF NOT EXISTS "certificate_language" text;
--> statement-breakpoint
ALTER TABLE "calibration_job"
  ADD COLUMN IF NOT EXISTS "certificate_language" text;
--> statement-breakpoint
ALTER TABLE "certificate_input"
  ADD COLUMN IF NOT EXISTS "language" text NOT NULL DEFAULT 'pt-BR';
--> statement-breakpoint
ALTER TABLE "organization" DROP CONSTRAINT IF EXISTS "organization_certificate_language_known";
--> statement-breakpoint
ALTER TABLE "organization"
  ADD CONSTRAINT "organization_certificate_language_known"
  CHECK ("certificate_language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en'));
--> statement-breakpoint
ALTER TABLE "customer" DROP CONSTRAINT IF EXISTS "customer_certificate_language_known";
--> statement-breakpoint
ALTER TABLE "customer"
  ADD CONSTRAINT "customer_certificate_language_known"
  CHECK ("certificate_language" IS NULL OR "certificate_language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en'));
--> statement-breakpoint
ALTER TABLE "calibration_job" DROP CONSTRAINT IF EXISTS "calibration_job_certificate_language_known";
--> statement-breakpoint
ALTER TABLE "calibration_job"
  ADD CONSTRAINT "calibration_job_certificate_language_known"
  CHECK ("certificate_language" IS NULL OR "certificate_language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en'));
--> statement-breakpoint
ALTER TABLE "certificate_input" DROP CONSTRAINT IF EXISTS "certificate_input_language_known";
--> statement-breakpoint
ALTER TABLE "certificate_input"
  ADD CONSTRAINT "certificate_input_language_known"
  CHECK ("language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en'));

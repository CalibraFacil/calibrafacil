ALTER TABLE "organization" DROP CONSTRAINT IF EXISTS "organization_certificate_language_known";
--> statement-breakpoint
ALTER TABLE "organization"
  ADD CONSTRAINT "organization_certificate_language_known"
  CHECK ("certificate_language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));
--> statement-breakpoint
ALTER TABLE "customer" DROP CONSTRAINT IF EXISTS "customer_certificate_language_known";
--> statement-breakpoint
ALTER TABLE "customer"
  ADD CONSTRAINT "customer_certificate_language_known"
  CHECK ("certificate_language" IS NULL OR "certificate_language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));
--> statement-breakpoint
ALTER TABLE "calibration_job" DROP CONSTRAINT IF EXISTS "calibration_job_certificate_language_known";
--> statement-breakpoint
ALTER TABLE "calibration_job"
  ADD CONSTRAINT "calibration_job_certificate_language_known"
  CHECK ("certificate_language" IS NULL OR "certificate_language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));
--> statement-breakpoint
ALTER TABLE "certificate_input" DROP CONSTRAINT IF EXISTS "certificate_input_language_known";
--> statement-breakpoint
ALTER TABLE "certificate_input"
  ADD CONSTRAINT "certificate_input_language_known"
  CHECK ("language" IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));

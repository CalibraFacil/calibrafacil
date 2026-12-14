SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "authorized_signatory" ADD COLUMN IF NOT EXISTS "title" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "legal_name" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "cnpj" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "street" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "number" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "complement" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "neighbourhood" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "city" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "state" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "cep" text;
--> statement-breakpoint
ALTER TABLE "reference_standard" ADD COLUMN IF NOT EXISTS "calibration_provider_accreditation_number" text;
--> statement-breakpoint
ALTER TABLE "reference_standard" ADD COLUMN IF NOT EXISTS "calibration_provider_mra_recognized" boolean DEFAULT false NOT NULL;

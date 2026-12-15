SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DROP TABLE IF EXISTS "drizzle"."__calibra_data_migrations";
--> statement-breakpoint
ALTER TABLE "integration_object_link" DROP COLUMN IF EXISTS "remote_legacy_id";
--> statement-breakpoint
ALTER TABLE "organization_signing_certificate" DROP CONSTRAINT IF EXISTS "organization_signing_certificate_custody_check";
--> statement-breakpoint
ALTER TABLE "organization_signing_certificate" ALTER COLUMN "kek_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "organization_signing_certificate" ALTER COLUMN "custody_format_version" SET DEFAULT 2;
--> statement-breakpoint
ALTER TABLE "organization_signing_certificate"
  ADD CONSTRAINT "organization_signing_certificate_custody_check"
  CHECK (custody_format_version = 2);

SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization" DROP CONSTRAINT IF EXISTS "organization_accreditation_body_code_known";
--> statement-breakpoint
ALTER TABLE "organization"
  DROP COLUMN IF EXISTS "accreditation_number",
  DROP COLUMN IF EXISTS "accreditation_body_code",
  DROP COLUMN IF EXISTS "accreditation_body",
  DROP COLUMN IF EXISTS "accreditation_active",
  DROP COLUMN IF EXISTS "accreditation_valid_from",
  DROP COLUMN IF EXISTS "accreditation_valid_until";

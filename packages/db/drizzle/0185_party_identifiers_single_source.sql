SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization"
  DROP COLUMN IF EXISTS "cnpj",
  DROP COLUMN IF EXISTS "permissionaria_authorization_number",
  DROP COLUMN IF EXISTS "permissionaria_authorization_state",
  DROP COLUMN IF EXISTS "neighbourhood",
  DROP COLUMN IF EXISTS "state",
  DROP COLUMN IF EXISTS "cep";
--> statement-breakpoint
ALTER TABLE "organization_unit"
  DROP COLUMN IF EXISTS "cnpj",
  DROP COLUMN IF EXISTS "neighbourhood",
  DROP COLUMN IF EXISTS "state",
  DROP COLUMN IF EXISTS "cep";
--> statement-breakpoint
ALTER TABLE "customer" DROP COLUMN IF EXISTS "tax_id";
--> statement-breakpoint
ALTER TABLE "supplier" DROP COLUMN IF EXISTS "tax_id";
--> statement-breakpoint
UPDATE "customer"
SET "address" = "address" - 'cep' - 'neighbourhood' - 'state'
WHERE "address" ?| ARRAY['cep', 'neighbourhood', 'state'];
--> statement-breakpoint
UPDATE "calibration_request"
SET "onsite_address" = "onsite_address" - 'cep' - 'neighbourhood' - 'state'
WHERE "onsite_address" ?| ARRAY['cep', 'neighbourhood', 'state'];
--> statement-breakpoint
UPDATE "calibration_visit"
SET "address" = "address" - 'cep' - 'neighbourhood' - 'state'
WHERE "address" ?| ARRAY['cep', 'neighbourhood', 'state'];

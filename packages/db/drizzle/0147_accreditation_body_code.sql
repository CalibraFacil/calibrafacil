SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization"
  ADD COLUMN IF NOT EXISTS "accreditation_body_code" text;
--> statement-breakpoint
ALTER TABLE "organization"
  DROP CONSTRAINT IF EXISTS "organization_accreditation_body_code_known";
--> statement-breakpoint
ALTER TABLE "organization"
  ADD CONSTRAINT "organization_accreditation_body_code_known" CHECK (
    "accreditation_body_code" IS NULL OR "accreditation_body_code" IN (
      'cgcre', 'a2la', 'anab', 'ias', 'nvlap', 'scc', 'ema', 'oaa',
      'ukas', 'dakks', 'cofrac', 'enac', 'accredia', 'other'
    )
  );
--> statement-breakpoint
UPDATE "organization"
  SET "accreditation_body_code" = 'cgcre'
  WHERE "accreditation_body_code" IS NULL
    AND (
      "accreditation_active" = true
      OR nullif(btrim("accreditation_number"), '') IS NOT NULL
    );

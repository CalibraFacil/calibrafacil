-- The accrediting body of a laboratory (discussion #416).
--
-- The certificate printed the Cgcre/RBC seal for every accredited laboratory and
-- reduced the accreditation number to its first six digits, so an A2LA laboratory
-- whose number is 7486.01 printed "CAL 748601" under "ABNT NBR ISO/IEC 17025": a
-- mark and a number no body issued. The laboratory now names its body:
--
-- accreditation_body_code: 'cgcre' (the RBC seal, unchanged) or another body
--   (A2LA, ANAB, IAS, NVLAP, SCC, EMA, OAA, UKAS, DAkkS, COFRAC, ENAC, ACCREDIA,
--   or 'other' with the name in accreditation_body), which prints no seal artwork
--   and the number as text, exactly as stored. NULL = not chosen: no seal.
--
-- Every laboratory that already declared an accreditation (the toggle on, or a
-- number) was a Cgcre/RBC laboratory: it is marked 'cgcre' and its number and
-- free-text body are left as they are, so its certificates print what they
-- printed. Issued certificates are untouched (their frozen input carries no body
-- and reads as Cgcre).
--
-- The CHECK is also in sql/schema-extras.sql. Idempotent.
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

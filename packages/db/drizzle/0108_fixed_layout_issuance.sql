ALTER TABLE "issued_certificate_snapshot"
  ADD COLUMN IF NOT EXISTS "layout_key" text,
  ADD COLUMN IF NOT EXISTS "layout_version" text,
  ADD COLUMN IF NOT EXISTS "renderer_version" text;

ALTER TABLE "issued_certificate_snapshot"
  ADD COLUMN IF NOT EXISTS "legacy_xlsx" jsonb;

UPDATE "issued_certificate_snapshot"
SET "legacy_xlsx" = jsonb_strip_nulls(
      jsonb_build_object(
        'filledXlsxR2Key', "filled_xlsx_r2_key",
        'filledXlsxSha256', "filled_xlsx_sha256",
        'bindingManifestSha256', "binding_manifest_sha256",
        'templateId', "template_id",
        'templateVersionId', "template_version_id"
      )
    )
WHERE "legacy_xlsx" IS NULL
  AND "filled_xlsx_r2_key" IS NOT NULL;

ALTER TABLE "issued_certificate_snapshot"
  DROP COLUMN IF EXISTS "filled_xlsx_r2_key",
  DROP COLUMN IF EXISTS "filled_xlsx_sha256",
  DROP COLUMN IF EXISTS "binding_manifest_sha256";

ALTER TABLE "issued_certificate_snapshot"
  ALTER COLUMN "render_policy" DROP NOT NULL;

DROP TABLE IF EXISTS "certificate_template_version";
DROP TABLE IF EXISTS "certificate_template";

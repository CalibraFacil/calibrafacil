DELETE FROM "certificate_template_preview"
WHERE "template_version_id" IN (
  SELECT "id" FROM "certificate_template_version" WHERE "engine" = 'wysiwyg'
);--> statement-breakpoint

DELETE FROM "certificate_template_assignment"
WHERE "template_version_id" IN (
  SELECT "id" FROM "certificate_template_version" WHERE "engine" = 'wysiwyg'
);--> statement-breakpoint

DELETE FROM "certificate_template" t
WHERE EXISTS (
  SELECT 1 FROM "certificate_template_version" v
  WHERE v."template_id" = t."id" AND v."engine" = 'wysiwyg'
)
AND NOT EXISTS (
  SELECT 1 FROM "certificate_template_version" v
  WHERE v."template_id" = t."id" AND v."engine" <> 'wysiwyg'
);--> statement-breakpoint

DELETE FROM "certificate_template_version" WHERE "engine" = 'wysiwyg';--> statement-breakpoint

ALTER TABLE "certificate_template_version" DROP CONSTRAINT IF EXISTS "ctv_engine_payload_check";--> statement-breakpoint
ALTER TABLE "certificate_template_version" DROP COLUMN IF EXISTS "engine";--> statement-breakpoint
ALTER TABLE "certificate_template_version" DROP COLUMN IF EXISTS "document_json";--> statement-breakpoint
ALTER TABLE "certificate_template_version" DROP COLUMN IF EXISTS "document_sha256";--> statement-breakpoint
ALTER TABLE "certificate_template_version" ALTER COLUMN "xlsx_r2_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "certificate_template_version" ALTER COLUMN "xlsx_sha256" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "certificate_template_version" ALTER COLUMN "binding_manifest" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "certificate_template_version" ALTER COLUMN "binding_manifest_sha256" SET NOT NULL;--> statement-breakpoint

ALTER TABLE "issued_certificate_snapshot" DROP CONSTRAINT IF EXISTS "ics_engine_artifact_check";--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot" DROP COLUMN IF EXISTS "engine";--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot" DROP COLUMN IF EXISTS "compiled_html_r2_key";--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot" DROP COLUMN IF EXISTS "compiled_html_sha256";--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot" ALTER COLUMN "filled_xlsx_r2_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot" ALTER COLUMN "filled_xlsx_sha256" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "issued_certificate_snapshot" ALTER COLUMN "binding_manifest_sha256" SET NOT NULL;--> statement-breakpoint

DROP TABLE IF EXISTS "organization_media";

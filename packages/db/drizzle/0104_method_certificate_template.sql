ALTER TABLE "calibration_method" ADD COLUMN "certificate_template_id" integer;--> statement-breakpoint
ALTER TABLE "calibration_method" ADD CONSTRAINT "calibration_method_certificate_template_id_certificate_template_id_fk"
  FOREIGN KEY ("certificate_template_id") REFERENCES "public"."certificate_template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "method_certificate_template_id_idx" ON "calibration_method" USING btree ("certificate_template_id");--> statement-breakpoint

UPDATE "calibration_method" m
SET "certificate_template_id" = picked.template_id
FROM (
  SELECT DISTINCT ON (a."method_id") a."method_id", a."template_id"
  FROM "certificate_template_assignment" a
  WHERE a."status" = 'ACTIVE' AND a."method_id" IS NOT NULL
  ORDER BY a."method_id", a."priority" DESC, a."created_at" DESC
) picked
WHERE m."id" = picked."method_id" AND m."certificate_template_id" IS NULL;--> statement-breakpoint

UPDATE "calibration_method" m
SET "certificate_template_id" = picked.template_id
FROM (
  SELECT DISTINCT ON (a."organization_id") a."organization_id", a."template_id"
  FROM "certificate_template_assignment" a
  WHERE a."status" = 'ACTIVE' AND a."method_id" IS NULL
  ORDER BY a."organization_id", a."priority" DESC, a."created_at" DESC
) picked
WHERE m."organization_id" = picked."organization_id"
  AND m."certificate_template_id" IS NULL;

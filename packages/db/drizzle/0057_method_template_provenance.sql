ALTER TABLE "calibration_method" ADD COLUMN IF NOT EXISTS "template_key" text;
ALTER TABLE "calibration_method" ADD COLUMN IF NOT EXISTS "template_version" integer;

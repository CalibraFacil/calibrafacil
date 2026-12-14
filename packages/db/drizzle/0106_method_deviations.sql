ALTER TABLE "calibration_job"
  ADD COLUMN IF NOT EXISTS "method_deviations" text;

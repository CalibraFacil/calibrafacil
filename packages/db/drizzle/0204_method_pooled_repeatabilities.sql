ALTER TABLE "calibration_method" ADD COLUMN "pooled_repeatabilities" jsonb DEFAULT '[]'::jsonb NOT NULL;

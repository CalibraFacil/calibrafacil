ALTER TABLE "calibration_method" ADD COLUMN "curve_fits" jsonb DEFAULT '[]'::jsonb NOT NULL;

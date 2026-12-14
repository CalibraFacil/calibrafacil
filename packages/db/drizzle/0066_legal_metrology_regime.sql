ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "metrology_regime" text DEFAULT 'INDUSTRIAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "regulated_interval" jsonb;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "next_legal_verification_date" timestamp;--> statement-breakpoint
UPDATE "asset" SET "metrology_regime" = 'LEGAL' WHERE "subject_to_legal_metrology" = true;

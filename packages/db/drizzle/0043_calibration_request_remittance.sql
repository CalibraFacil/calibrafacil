ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "delivery_method" text DEFAULT 'dropoff' NOT NULL;--> statement-breakpoint
ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "invoice_remittance_number" text;--> statement-breakpoint
ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "invoice_remittance_key" text;--> statement-breakpoint
ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "invoice_remittance_issued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "carrier_name" text;

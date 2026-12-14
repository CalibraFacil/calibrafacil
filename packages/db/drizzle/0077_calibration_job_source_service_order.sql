ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "source_service_order_id" integer;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "calibration_job" ADD CONSTRAINT "calibration_job_source_service_order_id_service_order_id_fk" FOREIGN KEY ("source_service_order_id") REFERENCES "public"."service_order"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "job_source_service_order_id_idx" ON "calibration_job" ("source_service_order_id");

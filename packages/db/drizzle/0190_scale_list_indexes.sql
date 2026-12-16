CREATE INDEX IF NOT EXISTS "job_org_unit_created_idx" ON "calibration_job" USING btree ("organization_id","unit_id","created_at" DESC,"id" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "job_org_unit_status_created_idx" ON "calibration_job" USING btree ("organization_id","unit_id","status","created_at" DESC,"id" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "job_org_approved_at_idx" ON "calibration_job" USING btree ("organization_id","approved_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "job_open_org_due_idx" ON "calibration_job" USING btree ("organization_id","due_date") WHERE "status" IN ('DRAFT', 'IN_PROGRESS', 'REVIEW');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notification_org_recipient_created_idx" ON "notification" USING btree ("organization_id","recipient_user_id","created_at" DESC);

SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "submitted_by" text;
--> statement-breakpoint
ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "submitted_at" timestamp;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'calibration_job_submitted_by_user_id_fk'
  ) THEN
    ALTER TABLE "calibration_job"
      ADD CONSTRAINT "calibration_job_submitted_by_user_id_fk"
      FOREIGN KEY ("submitted_by") REFERENCES "public"."user"("id") ON DELETE RESTRICT;
  END IF;
END $$;
--> statement-breakpoint
UPDATE "calibration_job" AS j
   SET "submitted_by" = s."performed_by",
       "submitted_at" = s."performed_at"
  FROM (
    SELECT DISTINCT ON ("job_id", "organization_id")
           "job_id", "organization_id", "performed_by", "performed_at"
      FROM "job_audit_log"
     WHERE "action" = 'submit'
     ORDER BY "job_id", "organization_id", "performed_at" DESC, "id" DESC
  ) AS s
 WHERE s."job_id" = j."id"
   AND s."organization_id" = j."organization_id"
   AND j."submitted_by" IS NULL
   AND j."status" NOT IN ('APPROVED', 'SUPERSEDED');

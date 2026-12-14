CREATE TABLE IF NOT EXISTS "certificate_input" (
  "id" serial PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL,
  "job_id" integer NOT NULL,
  "schema_version" integer NOT NULL,
  "input" jsonb NOT NULL,
  "sha256" text NOT NULL,
  "layout_key" text NOT NULL,
  "layout_version" text NOT NULL,
  "engine_version" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'certificate_input_organization_id_organization_id_fk') THEN
    ALTER TABLE "certificate_input"
      ADD CONSTRAINT "certificate_input_organization_id_organization_id_fk"
      FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id")
      ON DELETE restrict ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'certificate_input_job_id_calibration_job_id_fk') THEN
    ALTER TABLE "certificate_input"
      ADD CONSTRAINT "certificate_input_job_id_calibration_job_id_fk"
      FOREIGN KEY ("job_id") REFERENCES "public"."calibration_job"("id")
      ON DELETE restrict ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'certificate_input_job_id_tenant_fk') THEN
    ALTER TABLE "certificate_input"
      ADD CONSTRAINT "certificate_input_job_id_tenant_fk"
      FOREIGN KEY ("job_id", "organization_id")
      REFERENCES "public"."calibration_job"("id", "organization_id")
      ON DELETE restrict ON UPDATE no action;
  END IF;
END
$$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "certificate_input_job_uidx" ON "certificate_input" USING btree ("job_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "certificate_input_org_idx" ON "certificate_input" USING btree ("organization_id");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION calibra_certificate_input_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  job_status text;
BEGIN
  IF calibra_history_rewrite_allowed() THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    SELECT status INTO job_status FROM public.calibration_job WHERE id = OLD.job_id;
    IF job_status = 'REVIEW' THEN
      RETURN OLD;
    END IF;
  END IF;

  RAISE EXCEPTION 'certificate_input row % (job %): the frozen certificate input is immutable: % is not allowed',
    OLD.id, OLD.job_id, TG_OP
    USING ERRCODE = 'P0001',
          TABLE = TG_TABLE_NAME,
          HINT = 'The input of an approved certificate is frozen; amend the job instead of editing it.';
END
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS certificate_input_immutable_guard ON public.certificate_input;
--> statement-breakpoint
CREATE TRIGGER certificate_input_immutable_guard
  BEFORE UPDATE OR DELETE ON public.certificate_input
  FOR EACH ROW EXECUTE FUNCTION calibra_certificate_input_guard();

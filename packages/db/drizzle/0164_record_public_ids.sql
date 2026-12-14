ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calibration_request_public_id_unique" ON "calibration_request" ("public_id");--> statement-breakpoint
ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calibration_job_public_id_unique" ON "calibration_job" ("public_id");--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "customer_public_id_unique" ON "customer" ("public_id");--> statement-breakpoint
ALTER TABLE "customer_group" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "customer_group_public_id_unique" ON "customer_group" ("public_id");--> statement-breakpoint
ALTER TABLE "reference_standard" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reference_standard_public_id_unique" ON "reference_standard" ("public_id");--> statement-breakpoint
ALTER TABLE "calibration_method" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calibration_method_public_id_unique" ON "calibration_method" ("public_id");--> statement-breakpoint
ALTER TABLE "non_conformance" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "non_conformance_public_id_unique" ON "non_conformance" ("public_id");--> statement-breakpoint
ALTER TABLE "corrective_action" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "corrective_action_public_id_unique" ON "corrective_action" ("public_id");--> statement-breakpoint
ALTER TABLE "calibration_visit" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calibration_visit_public_id_unique" ON "calibration_visit" ("public_id");--> statement-breakpoint
ALTER TABLE "service" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "service_public_id_unique" ON "service" ("public_id");--> statement-breakpoint
ALTER TABLE "material" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "material_public_id_unique" ON "material" ("public_id");--> statement-breakpoint
ALTER TABLE "proficiency_test" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "proficiency_test_public_id_unique" ON "proficiency_test" ("public_id");--> statement-breakpoint
ALTER TABLE "control_chart" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "control_chart_public_id_unique" ON "control_chart" ("public_id");--> statement-breakpoint
ALTER TABLE "commercial_agreement" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commercial_agreement_public_id_unique" ON "commercial_agreement" ("public_id");--> statement-breakpoint
ALTER TABLE "personnel_competence" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "personnel_competence_public_id_unique" ON "personnel_competence" ("public_id");

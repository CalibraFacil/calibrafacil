ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "calibration_request" ADD CONSTRAINT "calibration_request_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "calibration_job" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "calibration_job" ADD CONSTRAINT "calibration_job_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "customer_group" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "customer_group" ADD CONSTRAINT "customer_group_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "reference_standard" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "reference_standard" ADD CONSTRAINT "reference_standard_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "calibration_method" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "calibration_method" ADD CONSTRAINT "calibration_method_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "non_conformance" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "non_conformance" ADD CONSTRAINT "non_conformance_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "corrective_action" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "corrective_action" ADD CONSTRAINT "corrective_action_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "calibration_visit" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "calibration_visit" ADD CONSTRAINT "calibration_visit_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "service" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "service" ADD CONSTRAINT "service_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "material" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "material" ADD CONSTRAINT "material_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "proficiency_test" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "proficiency_test" ADD CONSTRAINT "proficiency_test_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "control_chart" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "control_chart" ADD CONSTRAINT "control_chart_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "commercial_agreement" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "commercial_agreement" ADD CONSTRAINT "commercial_agreement_public_id_unique" UNIQUE ("public_id");--> statement-breakpoint
ALTER TABLE "personnel_competence" ADD COLUMN IF NOT EXISTS "public_id" text DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "personnel_competence" ADD CONSTRAINT "personnel_competence_public_id_unique" UNIQUE ("public_id");

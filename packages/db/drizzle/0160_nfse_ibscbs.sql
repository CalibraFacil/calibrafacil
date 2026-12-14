SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "nfse_fiscal_profile" ADD COLUMN IF NOT EXISTS "ibs_cbs_simples_regime" text;
--> statement-breakpoint
ALTER TABLE "service_fiscal_code" ADD COLUMN IF NOT EXISTS "simples_activity_code" text;
--> statement-breakpoint
ALTER TABLE "service_fiscal_code" ADD COLUMN IF NOT EXISTS "ibs_cbs_operation_at_lab" text;
--> statement-breakpoint
ALTER TABLE "service_fiscal_code" ADD COLUMN IF NOT EXISTS "ibs_cbs_operation_on_site" text;
--> statement-breakpoint
ALTER TABLE "service_fiscal_code" ADD COLUMN IF NOT EXISTS "ibs_cbs_cst" text;
--> statement-breakpoint
ALTER TABLE "service_fiscal_code" ADD COLUMN IF NOT EXISTS "ibs_cbs_class_code" text;

ALTER TABLE "customer_audit_log" DROP CONSTRAINT IF EXISTS "customer_audit_log_customer_id_customer_id_fk";
--> statement-breakpoint
ALTER TABLE "method_audit_log" DROP CONSTRAINT IF EXISTS "method_audit_log_method_id_calibration_method_id_fk";

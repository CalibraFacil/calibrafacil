ALTER TABLE "asset_audit_log" DROP CONSTRAINT IF EXISTS "asset_audit_log_asset_id_asset_id_fk";--> statement-breakpoint
ALTER TABLE "job_audit_log" DROP CONSTRAINT IF EXISTS "job_audit_log_job_id_calibration_job_id_fk";--> statement-breakpoint
ALTER TABLE "reference_standard_audit_log" DROP CONSTRAINT IF EXISTS "reference_standard_audit_log_standard_id_reference_standard_id_fk";--> statement-breakpoint
ALTER TABLE "service_audit_log" DROP CONSTRAINT IF EXISTS "service_audit_log_service_id_service_id_fk";--> statement-breakpoint
ALTER TABLE "calibration_request_audit_log" DROP CONSTRAINT IF EXISTS "calibration_request_audit_log_request_id_calibration_request_id_fk";--> statement-breakpoint
ALTER TABLE "certificate_release_audit_log" DROP CONSTRAINT IF EXISTS "certificate_release_audit_log_certificate_release_id_certificate_release_id_fk";--> statement-breakpoint
ALTER TABLE "certificate_release_audit_log" DROP CONSTRAINT IF EXISTS "certificate_release_audit_log_organization_id_organization_id_fk";--> statement-breakpoint
ALTER TABLE "corrective_action_audit_log" DROP CONSTRAINT IF EXISTS "corrective_action_audit_log_capa_id_corrective_action_id_fk";--> statement-breakpoint
ALTER TABLE "non_conformance_audit_log" DROP CONSTRAINT IF EXISTS "non_conformance_audit_log_nc_id_non_conformance_id_fk";--> statement-breakpoint
ALTER TABLE "personnel_competence_audit_log" DROP CONSTRAINT IF EXISTS "personnel_competence_audit_log_competence_id_personnel_competence_id_fk";--> statement-breakpoint
ALTER TABLE "training_record_audit_log" DROP CONSTRAINT IF EXISTS "training_record_audit_log_training_record_id_training_record_id_fk";--> statement-breakpoint
ALTER TABLE "authorized_signatory_audit_log" DROP CONSTRAINT IF EXISTS "authorized_signatory_audit_log_signatory_id_authorized_signatory_id_fk";--> statement-breakpoint
ALTER TABLE "organization_api_key_audit_log" DROP CONSTRAINT IF EXISTS "organization_api_key_audit_log_api_key_id_organization_api_key_id_fk";--> statement-breakpoint
ALTER TABLE "organization_api_key_audit_log" DROP CONSTRAINT IF EXISTS "organization_api_key_audit_log_organization_id_organization_id_fk";

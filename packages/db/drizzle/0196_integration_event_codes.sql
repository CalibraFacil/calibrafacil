TRUNCATE TABLE "integration_event_log";
--> statement-breakpoint
ALTER TABLE "integration_event_log" DROP COLUMN "message";
--> statement-breakpoint
ALTER TABLE "integration_event_log" ADD COLUMN "content" jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "integration_sync_run" DROP COLUMN "error_summary";
--> statement-breakpoint
ALTER TABLE "integration_sync_run" ADD COLUMN "failure" jsonb;
--> statement-breakpoint
ALTER TABLE "integration_sync_item" DROP COLUMN "last_error_code";
--> statement-breakpoint
ALTER TABLE "integration_sync_item" DROP COLUMN "last_error_message";
--> statement-breakpoint
ALTER TABLE "integration_sync_item" ADD COLUMN "last_failure" jsonb;
--> statement-breakpoint
ALTER TABLE "organization_integration" DROP COLUMN "last_validation_error";
--> statement-breakpoint
ALTER TABLE "organization_integration" ADD COLUMN "last_validation_failure" jsonb;

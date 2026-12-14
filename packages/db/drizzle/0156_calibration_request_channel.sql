SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "calibration_request" ADD COLUMN IF NOT EXISTS "channel" text DEFAULT 'portal' NOT NULL;
--> statement-breakpoint
ALTER TABLE "calibration_request" DROP CONSTRAINT IF EXISTS "calibration_request_channel_check";
--> statement-breakpoint
ALTER TABLE "calibration_request"
  ADD CONSTRAINT "calibration_request_channel_check"
  CHECK ("channel" IN ('portal', 'phone', 'email', 'api'));

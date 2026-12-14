SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "corrective_action" ADD COLUMN IF NOT EXISTS "verification_independence" text;
--> statement-breakpoint
ALTER TABLE "corrective_action" ADD COLUMN IF NOT EXISTS "verification_independence_justification" text;

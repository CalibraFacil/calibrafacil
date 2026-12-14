SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "automatic_send_open_order"
  ADD COLUMN IF NOT EXISTS "last_full_evaluation_at" timestamp;
--> statement-breakpoint
UPDATE "automatic_send_open_order"
  SET "last_full_evaluation_at" = "last_evaluated_at"
  WHERE "last_full_evaluation_at" IS NULL;
--> statement-breakpoint
ALTER TABLE "automatic_send_open_order"
  ALTER COLUMN "last_full_evaluation_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "automatic_send_open_order"
  ALTER COLUMN "last_full_evaluation_at" SET NOT NULL;

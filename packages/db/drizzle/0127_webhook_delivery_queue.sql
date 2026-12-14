SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "public_api_webhook_subscription" ADD COLUMN IF NOT EXISTS "disabled_at" timestamp;
--> statement-breakpoint
ALTER TABLE "public_api_webhook_subscription" ADD COLUMN IF NOT EXISTS "disabled_reason" text;
--> statement-breakpoint
ALTER TABLE "public_api_webhook_delivery" ADD COLUMN IF NOT EXISTS "attempts" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "public_api_webhook_delivery" ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamp;
--> statement-breakpoint
UPDATE "public_api_webhook_delivery" d
SET "response_body" = (
  SELECT left(d."response_body", max(n))
  FROM generate_series(0, 512) AS n
  WHERE octet_length(left(d."response_body", n)) <= 512
)
WHERE octet_length(d."response_body") > 512;

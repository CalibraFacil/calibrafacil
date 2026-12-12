-- The automatic send's once-a-day safety net (billing council round 4).
--
-- The `automatic-send` cron sends an open order again (its send runs, locking the order) when
-- the fingerprint of what the send reads changed, and once a day anyway, as a safety net for an
-- input the fingerprint might miss. The net measured the day from `last_evaluated_at`, which
-- every unchanged run moves (it is the rotation's clock), so on a cron that looks at every open
-- order every five minutes it never fired.
--
-- last_full_evaluation_at: when the order's send last ran. Set with the outcome it recorded;
-- an unchanged run (or a failed one) moves only `last_evaluated_at`. Existing rows start from
-- their last evaluation.
--
-- Also from this change (no DDL): the `deferred_retry` outcome (non-final: a transient database
-- error, evaluated again on the next run); the audit rows and the open-order row of one
-- evaluation are written in one transaction; "Enviar" settles the order's open rows with a
-- final row; the cron settles open rows of canceled or no-revenue-closed orders.
--
-- Idempotent.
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

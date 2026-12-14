SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "sync_applied_event" ADD COLUMN IF NOT EXISTS "aggregate_version" integer;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sync_applied_event_aggregate_idx"
  ON "sync_applied_event" USING btree ("organization_id", "entity_type", "entity_id");

ALTER TABLE "commercial_offer" ADD COLUMN IF NOT EXISTS "approval_request_id" integer;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "commercial_offer" ADD CONSTRAINT "commercial_offer_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commercial_offer_approval_request_idx" ON "commercial_offer" USING btree ("approval_request_id");

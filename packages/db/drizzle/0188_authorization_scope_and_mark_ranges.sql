SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "legal_metrology_authorization" DROP COLUMN IF EXISTS "instrument_categories";
--> statement-breakpoint
ALTER TABLE "legal_metrology_authorization" ADD COLUMN "instrument_categories" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "legal_metrology_authorization" ADD COLUMN IF NOT EXISTS "scope_description" text;
--> statement-breakpoint
ALTER TABLE legal_metrology_authorization DROP CONSTRAINT IF EXISTS legal_metrology_authorization_instrument_categories_known;
--> statement-breakpoint
ALTER TABLE legal_metrology_authorization
  ADD CONSTRAINT legal_metrology_authorization_instrument_categories_known CHECK (jsonb_typeof(instrument_categories) = 'array' AND instrument_categories <@ '["nawi", "weights"]'::jsonb);
--> statement-breakpoint
ALTER TABLE "mark_event" ADD COLUMN IF NOT EXISTS "mark_ids" integer[];

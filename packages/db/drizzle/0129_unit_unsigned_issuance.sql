SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "unsigned_issuance_reason" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "unsigned_issuance_set_by" text;
--> statement-breakpoint
ALTER TABLE "organization_unit" ADD COLUMN IF NOT EXISTS "unsigned_issuance_set_at" timestamp;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'organization_unit_unsigned_issuance_set_by_user_id_fk'
  ) THEN
    ALTER TABLE "organization_unit"
      ADD CONSTRAINT "organization_unit_unsigned_issuance_set_by_user_id_fk"
      FOREIGN KEY ("unsigned_issuance_set_by") REFERENCES "public"."user"("id") ON DELETE SET NULL;
  END IF;
END $$;

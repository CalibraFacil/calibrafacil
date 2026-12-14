SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization_integration" ADD COLUMN IF NOT EXISTS "unit_id" integer;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organization_integration"
    ADD CONSTRAINT "organization_integration_unit_id_organization_unit_id_fk"
    FOREIGN KEY ("unit_id") REFERENCES "organization_unit"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "organization_integration"
    ADD CONSTRAINT "organization_integration_unit_id_tenant_fk"
    FOREIGN KEY ("unit_id", "organization_id") REFERENCES "organization_unit"("id", "organization_id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organization_integration_unit_idx"
  ON "organization_integration" USING btree ("unit_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "organization_integration_unit_active_uidx"
  ON "organization_integration" USING btree ("organization_id", "type", "unit_id")
  WHERE (("status" = 'ACTIVE') AND ("unit_id" IS NOT NULL));

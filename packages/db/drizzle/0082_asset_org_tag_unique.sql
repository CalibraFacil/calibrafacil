ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "lab_organization_id" text;--> statement-breakpoint

UPDATE "asset"
SET "lab_organization_id" = "customer"."lab_organization_id"
FROM "customer"
WHERE "asset"."customer_id" = "customer"."id"
  AND "asset"."lab_organization_id" IS NULL;--> statement-breakpoint

ALTER TABLE "asset" ALTER COLUMN "lab_organization_id" SET NOT NULL;--> statement-breakpoint

DO $$ BEGIN
 ALTER TABLE "asset" ADD CONSTRAINT "asset_lab_organization_id_organization_id_fk" FOREIGN KEY ("lab_organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "asset_lab_org_tag_uidx" ON "asset" USING btree ("lab_organization_id","tag");--> statement-breakpoint

ALTER TABLE "asset" DROP CONSTRAINT IF EXISTS "asset_tag_unique";--> statement-breakpoint
DROP INDEX IF EXISTS "asset_tag_uidx";

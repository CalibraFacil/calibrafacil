SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "non_conformance" DROP CONSTRAINT IF EXISTS "non_conformance_nc_number_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "nc_number_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "nc_org_number_uidx" ON "non_conformance" USING btree ("organization_id", "nc_number");
--> statement-breakpoint
ALTER TABLE "corrective_action" DROP CONSTRAINT IF EXISTS "corrective_action_capa_number_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "capa_number_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "capa_org_number_uidx" ON "corrective_action" USING btree ("organization_id", "capa_number");

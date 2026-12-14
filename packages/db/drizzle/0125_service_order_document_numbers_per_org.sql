SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DROP INDEX IF EXISTS "service_order_intake_document_number_version_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "service_order_intake_document_org_number_version_uidx" ON "service_order_intake_document" USING btree ("organization_id", "document_number", "version");
--> statement-breakpoint
DROP INDEX IF EXISTS "service_order_tag_number_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "service_order_tag_org_number_uidx" ON "service_order_tag" USING btree ("organization_id", "tag_number");
--> statement-breakpoint
DROP INDEX IF EXISTS "service_order_delivery_document_number_version_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "service_order_delivery_document_org_number_version_uidx" ON "service_order_delivery_document" USING btree ("organization_id", "document_number", "version");
--> statement-breakpoint
DROP INDEX IF EXISTS "service_order_quote_number_version_uidx";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "service_order_quote_org_number_version_uidx" ON "service_order_quote" USING btree ("organization_id", "quote_number", "version");

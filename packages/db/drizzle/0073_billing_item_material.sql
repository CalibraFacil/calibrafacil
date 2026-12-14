ALTER TABLE "billing_document_item" ADD COLUMN IF NOT EXISTS "material_id" integer;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "billing_document_item" ADD CONSTRAINT "billing_document_item_material_id_material_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."material"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_document_item_material_idx" ON "billing_document_item" ("material_id");

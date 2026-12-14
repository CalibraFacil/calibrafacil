ALTER TABLE "personnel_competence" DROP CONSTRAINT IF EXISTS "personnel_competence_user_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "personnel_competence" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "personnel_competence" ADD CONSTRAINT "personnel_competence_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

ALTER TABLE "training_record" DROP CONSTRAINT IF EXISTS "training_record_user_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "training_record" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "training_record" ADD CONSTRAINT "training_record_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

ALTER TABLE "authorized_signatory" DROP CONSTRAINT IF EXISTS "authorized_signatory_user_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "authorized_signatory" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "authorized_signatory" ADD CONSTRAINT "authorized_signatory_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint

ALTER TABLE "personnel_competence" DROP CONSTRAINT IF EXISTS "competence_org_user_asset_type_uidx";--> statement-breakpoint
DROP INDEX IF EXISTS "competence_org_user_asset_type_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "competence_org_user_asset_type_uidx" ON "personnel_competence" USING btree ("organization_id","user_id","asset_type_id") NULLS NOT DISTINCT WHERE "user_id" IS NOT NULL;--> statement-breakpoint

ALTER TABLE "authorized_signatory" DROP CONSTRAINT IF EXISTS "authorized_signatory_org_user_asset_type_uidx";--> statement-breakpoint
DROP INDEX IF EXISTS "authorized_signatory_org_user_asset_type_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "authorized_signatory_org_user_asset_type_uidx" ON "authorized_signatory" USING btree ("organization_id","user_id","asset_type_id") NULLS NOT DISTINCT WHERE "user_id" IS NOT NULL;

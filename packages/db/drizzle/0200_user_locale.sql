ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "locale" text;
--> statement-breakpoint
ALTER TABLE "portal_user" ADD COLUMN IF NOT EXISTS "locale" text;
--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "user_locale_known";
--> statement-breakpoint
ALTER TABLE "user"
  ADD CONSTRAINT "user_locale_known"
  CHECK ("locale" IS NULL OR "locale" IN ('pt-BR', 'en', 'fr-CA', 'es', 'de', 'fr-FR', 'it', 'nl', 'pl', 'pt-PT'));
--> statement-breakpoint
ALTER TABLE "portal_user" DROP CONSTRAINT IF EXISTS "portal_user_locale_known";
--> statement-breakpoint
ALTER TABLE "portal_user"
  ADD CONSTRAINT "portal_user_locale_known"
  CHECK ("locale" IS NULL OR "locale" IN ('pt-BR', 'en', 'fr-CA', 'es', 'de', 'fr-FR', 'it', 'nl', 'pl', 'pt-PT'));

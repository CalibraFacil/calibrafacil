SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization"
  ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'BRL' NOT NULL;
--> statement-breakpoint
ALTER TABLE "service_order"
  ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'BRL' NOT NULL;
--> statement-breakpoint
ALTER TABLE "material"
  ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'BRL' NOT NULL;
--> statement-breakpoint
ALTER TABLE "organization" DROP CONSTRAINT IF EXISTS "organization_currency_iso";
--> statement-breakpoint
ALTER TABLE "organization"
  ADD CONSTRAINT "organization_currency_iso" CHECK ("currency" ~ '^[A-Z]{3}$');
--> statement-breakpoint
ALTER TABLE "service_order" DROP CONSTRAINT IF EXISTS "service_order_currency_iso";
--> statement-breakpoint
ALTER TABLE "service_order"
  ADD CONSTRAINT "service_order_currency_iso" CHECK ("currency" ~ '^[A-Z]{3}$');
--> statement-breakpoint
ALTER TABLE "material" DROP CONSTRAINT IF EXISTS "material_currency_iso";
--> statement-breakpoint
ALTER TABLE "material"
  ADD CONSTRAINT "material_currency_iso" CHECK ("currency" ~ '^[A-Z]{3}$');

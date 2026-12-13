-- The laboratory's currency (GitHub discussion #416).
--
-- organization.currency: the ISO 4217 code a laboratory bills in, chosen by an owner or admin
-- in Settings. Every money record takes it when it is created; a record keeps the currency it
-- was created in, and amounts are never converted.
--
-- Most money tables already carry their own currency (service, commercial_agreement and its
-- service terms, billing_document, receivable_installment, billing_group,
-- job_commercial_snapshot, service_order_outsourced_cost). Two did not, and were read as reais:
--
-- * service_order.currency: the order's own work (its quotes and their items, the execution
--   items, the evaluation fee, the quoted and approved totals) is in this one currency. Quotes
--   and items belong to one order, so they take the order's instead of a column each.
-- * material.currency: a material's unit cost and price.
--
-- Existing rows were written in reais, so the three columns start as 'BRL' (the default fills
-- them) and nothing is converted. The CHECKs (three upper-case letters) are in
-- sql/schema-extras.sql too.
--
-- Idempotent.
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

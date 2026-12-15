SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization"
  ADD COLUMN IF NOT EXISTS "payment_iban" text,
  ADD COLUMN IF NOT EXISTS "payment_bic" text,
  ADD COLUMN IF NOT EXISTS "payment_account_name" text,
  ADD COLUMN IF NOT EXISTS "einvoice_endpoint" text;
--> statement-breakpoint
ALTER TABLE "customer"
  ADD COLUMN IF NOT EXISTS "buyer_reference" text,
  ADD COLUMN IF NOT EXISTS "einvoice_endpoint" text;
--> statement-breakpoint
ALTER TABLE "billing_document"
  ADD COLUMN IF NOT EXISTS "buyer_reference" text,
  ADD COLUMN IF NOT EXISTS "purchase_order_reference" text;

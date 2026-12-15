SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "legal_number" text;
--> statement-breakpoint
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "legal_status" text;
--> statement-breakpoint
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "legal_status_code" text;
--> statement-breakpoint
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "legal_detail" text;
--> statement-breakpoint
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "legal_status_at" timestamp;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "einvoice_transmission_legal_number_idx"
  ON "einvoice_transmission" USING btree ("organization_id", "legal_number");
--> statement-breakpoint
ALTER TABLE einvoice_connection DROP CONSTRAINT IF EXISTS einvoice_connection_provider_known;
ALTER TABLE einvoice_connection
  ADD CONSTRAINT einvoice_connection_provider_known CHECK (
    (provider = 'billit' AND channel = 'peppol')
    OR (provider = 'storecove' AND channel = 'peppol')
    OR (provider = 'pennylane' AND channel = 'fr_platform')
    OR (provider = 'afnor_pa' AND channel = 'fr_platform')
    OR (provider = 'lexware_office' AND channel = 'lexware_office')
    OR (provider = 'datev' AND channel = 'datev')
    OR (provider = 'quickbooks_online' AND channel = 'quickbooks_online')
    OR (provider = 'xero' AND channel = 'xero')
    OR (provider = 'fatture_in_cloud' AND channel = 'fatture_in_cloud')
    OR (provider = 'moloni' AND channel = 'moloni')
    OR (provider = 'holded' AND channel = 'holded')
  );
ALTER TABLE einvoice_connection DROP CONSTRAINT IF EXISTS einvoice_connection_remote_account_present;
ALTER TABLE einvoice_connection
  ADD CONSTRAINT einvoice_connection_remote_account_present CHECK (
    provider NOT IN ('quickbooks_online', 'xero', 'fatture_in_cloud', 'moloni')
    OR remote_account_id IS NOT NULL
  );
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_legal_status_known;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_legal_status_known CHECK (
    legal_status IS NULL
    OR legal_status IN (
      'draft',
      'issued',
      'pending',
      'delivered',
      'not_delivered',
      'discarded',
      'accepted',
      'refused',
      'deemed_accepted',
      'error',
      'cancelled'
    )
  );

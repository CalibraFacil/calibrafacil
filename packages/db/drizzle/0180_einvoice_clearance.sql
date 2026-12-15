ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_certificate" text;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_certificate_number" text;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_valid_from" timestamp;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_valid_until" timestamp;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_encrypted_key" text;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_encrypted_password" text;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_password_iv" text;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_kek_id" text;
ALTER TABLE "einvoice_connection" ADD COLUMN IF NOT EXISTS "csd_custody_format_version" integer;
--> statement-breakpoint
ALTER TABLE "payment_receipt" ADD CONSTRAINT "payment_receipt_id_org_uidx" UNIQUE ("id", "organization_id");
--> statement-breakpoint
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "payment_receipt_id" integer CONSTRAINT "einvoice_transmission_payment_receipt_id_payment_receipt_id_fk" REFERENCES "payment_receipt"("id") ON DELETE restrict;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "send_options" jsonb;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "clearance_number" text;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "clearance_at" timestamp;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "clearance_receipt" text;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "verification_url" text;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "cancel_reason" text;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "cancel_replacement" text;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "cancel_requested_at" timestamp;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp;
ALTER TABLE "einvoice_transmission" ADD COLUMN IF NOT EXISTS "cancel_receipt" text;
--> statement-breakpoint
ALTER TABLE "einvoice_transmission" ADD CONSTRAINT "einvoice_transmission_payment_receipt_id_tenant_fk" FOREIGN KEY ("payment_receipt_id", "organization_id") REFERENCES "payment_receipt"("id", "organization_id") ON DELETE restrict;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "einvoice_transmission_payment_receipt_idx"
  ON "einvoice_transmission" USING btree ("payment_receipt_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "einvoice_transmission_clearance_number_idx"
  ON "einvoice_transmission" USING btree ("organization_id", "clearance_number");
--> statement-breakpoint
DROP INDEX IF EXISTS einvoice_transmission_document_open_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS einvoice_transmission_document_open_uidx
  ON public.einvoice_transmission USING btree (billing_document_id, channel)
  WHERE ((billing_document_id IS NOT NULL) AND (status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')));
DROP INDEX IF EXISTS einvoice_transmission_credit_note_open_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS einvoice_transmission_credit_note_open_uidx
  ON public.einvoice_transmission USING btree (credit_note_id, channel)
  WHERE ((credit_note_id IS NOT NULL) AND (status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')));
CREATE UNIQUE INDEX IF NOT EXISTS einvoice_transmission_payment_receipt_open_uidx
  ON public.einvoice_transmission USING btree (payment_receipt_id, channel)
  WHERE ((payment_receipt_id IS NOT NULL) AND (status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')));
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
    OR (provider = 'ksef' AND channel = 'ksef')
    OR (provider = 'sw_sapien' AND channel = 'cfdi')
  );
ALTER TABLE einvoice_connection DROP CONSTRAINT IF EXISTS einvoice_connection_csd_complete;
ALTER TABLE einvoice_connection
  ADD CONSTRAINT einvoice_connection_csd_complete CHECK (
    num_nulls(csd_certificate, csd_certificate_number, csd_valid_from, csd_valid_until, csd_encrypted_key, csd_encrypted_password, csd_password_iv, csd_custody_format_version) IN (0, 8)
  );
ALTER TABLE einvoice_connection DROP CONSTRAINT IF EXISTS einvoice_connection_csd_cfdi_only;
ALTER TABLE einvoice_connection
  ADD CONSTRAINT einvoice_connection_csd_cfdi_only CHECK (csd_certificate IS NULL OR channel = 'cfdi');
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_one_subject;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_one_subject CHECK (num_nonnulls(billing_document_id, credit_note_id, payment_receipt_id) = 1);
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_payment_on_cfdi;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_payment_on_cfdi CHECK (payment_receipt_id IS NULL OR channel = 'cfdi');
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_cancel_reason_known;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_cancel_reason_known CHECK (cancel_reason IS NULL OR cancel_reason IN ('01', '02', '03', '04'));
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_cancel_replacement;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_cancel_replacement CHECK ((cancel_reason = '01') = (cancel_replacement IS NOT NULL) OR cancel_reason IS NULL);
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_send_options_object;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_send_options_object CHECK (send_options IS NULL OR jsonb_typeof(send_options) = 'object');
--> statement-breakpoint
-- BEGIN generated: calibra_einvoice_transmission_status_guard
CREATE OR REPLACE FUNCTION calibra_einvoice_transmission_status_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF calibra_history_rewrite_allowed()
     OR (calibra_session_is_owner()
         AND coalesce(current_setting('calibra.allow_status_repair', true), '') = 'on') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status IN ('QUEUED') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal e-invoice transmission creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A e-invoice transmission is created in QUEUED.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('QUEUED', 'SUBMITTED'),
    ('QUEUED', 'DELIVERED'),
    ('QUEUED', 'CLEARED'),
    ('QUEUED', 'FAILED'),
    ('SUBMITTED', 'FAILED'),
    ('FAILED', 'QUEUED'),
    ('SUBMITTED', 'DELIVERED'),
    ('SUBMITTED', 'IN_REVIEW'),
    ('SUBMITTED', 'ACCEPTED'),
    ('SUBMITTED', 'REJECTED'),
    ('SUBMITTED', 'PAID'),
    ('DELIVERED', 'IN_REVIEW'),
    ('DELIVERED', 'ACCEPTED'),
    ('DELIVERED', 'REJECTED'),
    ('DELIVERED', 'PAID'),
    ('IN_REVIEW', 'ACCEPTED'),
    ('IN_REVIEW', 'REJECTED'),
    ('IN_REVIEW', 'PAID'),
    ('ACCEPTED', 'IN_REVIEW'),
    ('ACCEPTED', 'PAID'),
    ('SUBMITTED', 'CLEARED'),
    ('CLEARED', 'CANCEL_REQUESTED'),
    ('CLEARED', 'CANCELLED'),
    ('CANCEL_REQUESTED', 'CANCELLED'),
    ('CANCEL_REQUESTED', 'CLEARED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal e-invoice transmission transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the e-invoice transmission with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_einvoice_transmission_status_guard

DROP TRIGGER IF EXISTS einvoice_transmission_status_transition_guard ON public.einvoice_transmission;
CREATE TRIGGER einvoice_transmission_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.einvoice_transmission
  FOR EACH ROW EXECUTE FUNCTION calibra_einvoice_transmission_status_guard();

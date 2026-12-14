ALTER TABLE integration_sync_item ALTER COLUMN status SET DEFAULT 'RUNNING';

ALTER TABLE service_order DROP CONSTRAINT IF EXISTS service_order_closed_xor_canceled;
ALTER TABLE service_order ADD CONSTRAINT service_order_closed_xor_canceled CHECK (closed_at IS NULL OR canceled_at IS NULL) NOT VALID;
ALTER TABLE service_order_quote DROP CONSTRAINT IF EXISTS service_order_quote_single_approver;
ALTER TABLE service_order_quote ADD CONSTRAINT service_order_quote_single_approver CHECK (approved_by_portal_user_id IS NULL OR approved_manually_by_user_id IS NULL) NOT VALID;
ALTER TABLE service_order_email_outbox DROP CONSTRAINT IF EXISTS service_order_email_outbox_processed_xor_dead_letter;
ALTER TABLE service_order_email_outbox ADD CONSTRAINT service_order_email_outbox_processed_xor_dead_letter CHECK (processed_at IS NULL OR dead_letter_at IS NULL) NOT VALID;
ALTER TABLE oot_email_outbox DROP CONSTRAINT IF EXISTS oot_email_outbox_processed_xor_dead_letter;
ALTER TABLE oot_email_outbox ADD CONSTRAINT oot_email_outbox_processed_xor_dead_letter CHECK (processed_at IS NULL OR dead_letter_at IS NULL) NOT VALID;
ALTER TABLE organization_signing_certificate DROP CONSTRAINT IF EXISTS organization_signing_certificate_revoked_inactive;
ALTER TABLE organization_signing_certificate ADD CONSTRAINT organization_signing_certificate_revoked_inactive CHECK (revoked_at IS NULL OR (NOT is_active AND NOT is_default)) NOT VALID;
ALTER TABLE organization_signing_certificate DROP CONSTRAINT IF EXISTS organization_signing_certificate_default_active;
ALTER TABLE organization_signing_certificate ADD CONSTRAINT organization_signing_certificate_default_active CHECK (NOT is_default OR is_active) NOT VALID;

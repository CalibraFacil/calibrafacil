CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION immutable_unaccent(text)
RETURNS text AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT;

ALTER TABLE personnel_competence DROP CONSTRAINT IF EXISTS competence_org_user_asset_type_uidx;
DROP INDEX IF EXISTS competence_org_user_asset_type_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS competence_org_user_asset_type_uidx
  ON public.personnel_competence USING btree (organization_id, user_id, asset_type_id)
  NULLS NOT DISTINCT WHERE (user_id IS NOT NULL);

ALTER TABLE authorized_signatory DROP CONSTRAINT IF EXISTS authorized_signatory_org_user_asset_type_uidx;
DROP INDEX IF EXISTS authorized_signatory_org_user_asset_type_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS authorized_signatory_org_user_asset_type_uidx
  ON public.authorized_signatory USING btree (organization_id, user_id, asset_type_id)
  NULLS NOT DISTINCT WHERE (user_id IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS standard_certificate_document_one_current_uidx
  ON public.reference_standard_certificate_document USING btree (standard_id)
  WHERE (is_current = true);

CREATE UNIQUE INDEX IF NOT EXISTS certificate_release_policy_org_default_uidx
  ON public.certificate_release_policy USING btree (organization_id)
  WHERE ((customer_id IS NULL) AND (commercial_agreement_id IS NULL)
    AND (service_category IS NULL) AND (archived_at IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS automatic_send_rule_org_default_uidx
  ON public.automatic_send_rule USING btree (organization_id)
  WHERE ((customer_id IS NULL) AND (commercial_agreement_id IS NULL)
    AND (service_category IS NULL) AND (archived_at IS NULL));

CREATE UNIQUE INDEX IF NOT EXISTS organization_integration_unit_active_uidx
  ON public.organization_integration USING btree (organization_id, type, unit_id)
  WHERE ((status = 'ACTIVE') AND (unit_id IS NOT NULL));

CREATE INDEX IF NOT EXISTS job_open_org_due_idx
  ON public.calibration_job (organization_id, due_date)
  WHERE status IN ('DRAFT', 'IN_PROGRESS', 'REVIEW');

CREATE INDEX IF NOT EXISTS accredited_scope_line_valid_until_idx
  ON public.accredited_scope_line USING btree (valid_until)
  WHERE (valid_until IS NOT NULL);

ALTER TABLE organization_email_domain
  DROP CONSTRAINT IF EXISTS organization_email_domain_mode_key_custody;
ALTER TABLE organization_email_domain
  ADD CONSTRAINT organization_email_domain_mode_key_custody CHECK (
    (
      mode = 'byok'
      AND resend_api_key_encrypted IS NOT NULL
      AND resend_api_key_iv IS NOT NULL
      AND resend_api_key_last4 IS NOT NULL
    )
    OR (
      mode = 'managed'
      AND resend_api_key_encrypted IS NULL
      AND resend_api_key_iv IS NULL
      AND resend_api_key_last4 IS NULL
    )
  );

CREATE OR REPLACE FUNCTION calibra_session_is_owner()
RETURNS boolean
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT pg_has_role(
           session_user,
           (SELECT c.relowner FROM pg_catalog.pg_class c WHERE c.oid = 'public.organization'::regclass),
           'MEMBER')
     AND pg_has_role(
           current_user,
           (SELECT c.relowner FROM pg_catalog.pg_class c WHERE c.oid = 'public.organization'::regclass),
           'MEMBER')
$$;
CREATE OR REPLACE FUNCTION calibra_history_rewrite_allowed()
RETURNS boolean
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT public.calibra_session_is_owner()
     AND coalesce(current_setting('calibra.allow_audit_rewrite', true), '') = 'on'
$$;
CREATE OR REPLACE FUNCTION calibra_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  old_j jsonb := to_jsonb(OLD);
  new_j jsonb;
BEGIN
  IF calibra_history_rewrite_allowed() THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 THEN
    new_j := to_jsonb(NEW);
    IF NOT EXISTS (
      SELECT 1
        FROM jsonb_each(old_j) o
        JOIN jsonb_each(new_j) n ON n.key = o.key
       WHERE o.value IS DISTINCT FROM n.value
         AND n.value <> 'null'::jsonb
    ) THEN
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION '% row % is append-only evidence: % is not allowed',
    TG_TABLE_NAME, coalesce(old_j ->> 'id', '?'), TG_OP
    USING ERRCODE = 'P0001',
          TABLE = TG_TABLE_NAME,
          HINT = 'Record a new row instead of rewriting or deleting an existing one.';
END
$$;
CREATE OR REPLACE FUNCTION calibra_calibration_job_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  old_j jsonb;
  new_j jsonb;
  col text;
  amending boolean;
BEGIN
  IF OLD.status NOT IN ('APPROVED', 'SUPERSEDED')
     OR calibra_history_rewrite_allowed() THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'calibration_job % (%): a % job cannot be deleted',
      OLD.id, OLD.job_id, OLD.status
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            HINT = 'Approved certificates are retained; amend the job instead of deleting it.';
  END IF;

  old_j := to_jsonb(OLD);
  new_j := to_jsonb(NEW);
  amending := OLD.status = 'APPROVED'
          AND NEW.status = 'SUPERSEDED'
          AND OLD.superseded_by_id IS NULL
          AND NEW.superseded_by_id IS NOT NULL;

  FOR col IN
    SELECT o.key
      FROM jsonb_each(old_j) o
      JOIN jsonb_each(new_j) n ON n.key = o.key
     WHERE o.value IS DISTINCT FROM n.value
     ORDER BY o.key
  LOOP
    CONTINUE WHEN col IN ('updated_at', 'label_url', 'method_name', 'method_version');
    CONTINUE WHEN amending
              AND col IN ('status', 'superseded_by_id', 'superseded_at', 'amendment_reason');
    CONTINUE WHEN CASE col
                    WHEN 'certificate_url' THEN OLD.certificate_url IS NULL
                    WHEN 'signature_metadata' THEN OLD.signature_metadata IS NULL
                    WHEN 'signature_verdict' THEN OLD.signature_verdict IS NULL
                    WHEN 'as_found_conformity' THEN OLD.as_found_conformity IS NULL
                    WHEN 'as_found_margins' THEN OLD.as_found_margins IS NULL
                    ELSE false
                  END;
    CONTINUE WHEN col IN ('visit_id', 'source_service_order_id',
                          'technician_id', 'approved_by', 'rejected_by')
              AND new_j -> col = 'null'::jsonb
              AND pg_trigger_depth() > 1;

    RAISE EXCEPTION 'calibration_job % (%): column % is frozen on a % job',
      OLD.id, OLD.job_id, col, OLD.status
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = col,
            HINT = 'Approved certificates are immutable; amend the job instead of editing it in place.';
  END LOOP;

  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS calibration_job_immutable_guard ON public.calibration_job;
CREATE TRIGGER calibration_job_immutable_guard
  BEFORE UPDATE OR DELETE ON public.calibration_job
  FOR EACH ROW EXECUTE FUNCTION calibra_calibration_job_guard();
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'issued_certificate_snapshot',
    'certificate_numbering_audit_log',
    'organization_api_key_audit_log',
    'customer_audit_log',
    'asset_audit_log',
    'method_audit_log',
    'service_audit_log',
    'reference_standard_audit_log',
    'job_audit_log',
    'financial_audit_log',
    'automatic_send_audit_log',
    'certificate_release_audit_log',
    'calibration_request_audit_log',
    'visit_audit_log',
    'accredited_scope_line_audit_log',
    'corrective_action_audit_log',
    'non_conformance_audit_log',
    'personnel_competence_audit_log',
    'training_record_audit_log',
    'authorized_signatory_audit_log',
    'proficiency_test_audit_log',
    'control_chart_audit_log',
    'asset_oot_audit_log',
    'organization_event_log',
    'integration_event_log',
    'service_order_event_log'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_append_only', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION calibra_append_only()',
      t || '_append_only', t);
  END LOOP;
END
$$;
DROP TRIGGER IF EXISTS platform_event_log_append_only ON public.platform_event_log;
CREATE TRIGGER platform_event_log_append_only
  BEFORE UPDATE OR DELETE ON public.platform_event_log
  FOR EACH ROW EXECUTE FUNCTION calibra_append_only();
DROP TRIGGER IF EXISTS organization_compliance_audit_log_append_only ON public.organization_compliance_audit_log;
CREATE TRIGGER organization_compliance_audit_log_append_only
  BEFORE UPDATE OR DELETE ON public.organization_compliance_audit_log
  FOR EACH ROW EXECUTE FUNCTION calibra_append_only();
ALTER TABLE organization_signing_certificate DROP CONSTRAINT IF EXISTS organization_signing_certificate_custody_check;
ALTER TABLE organization_signing_certificate
  ADD CONSTRAINT organization_signing_certificate_custody_check
  CHECK (custody_format_version = 2);
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_retention_years_min;
ALTER TABLE organization
  ADD CONSTRAINT organization_retention_years_min CHECK (retention_years >= 5);
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_soft_delete_suspended;
ALTER TABLE organization
  ADD CONSTRAINT organization_soft_delete_suspended
  CHECK (deleted_at IS NULL OR status = 'SUSPENDED');
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_currency_iso;
ALTER TABLE organization
  ADD CONSTRAINT organization_currency_iso CHECK (currency ~ '^[A-Z]{3}$');
ALTER TABLE calibration_request DROP CONSTRAINT IF EXISTS calibration_request_channel_check;
ALTER TABLE calibration_request
  ADD CONSTRAINT calibration_request_channel_check
  CHECK (channel IN ('portal', 'phone', 'email', 'api'));
ALTER TABLE service_order DROP CONSTRAINT IF EXISTS service_order_currency_iso;
ALTER TABLE service_order
  ADD CONSTRAINT service_order_currency_iso CHECK (currency ~ '^[A-Z]{3}$');
ALTER TABLE material DROP CONSTRAINT IF EXISTS material_currency_iso;
ALTER TABLE material
  ADD CONSTRAINT material_currency_iso CHECK (currency ~ '^[A-Z]{3}$');
ALTER TABLE "user" DROP CONSTRAINT IF EXISTS user_locale_known;
ALTER TABLE "user"
  ADD CONSTRAINT user_locale_known
  CHECK (locale IS NULL OR locale IN ('pt-BR', 'en', 'fr-CA', 'es', 'de', 'fr-FR', 'it', 'nl', 'pl', 'pt-PT'));
ALTER TABLE portal_user DROP CONSTRAINT IF EXISTS portal_user_locale_known;
ALTER TABLE portal_user
  ADD CONSTRAINT portal_user_locale_known
  CHECK (locale IS NULL OR locale IN ('pt-BR', 'en', 'fr-CA', 'es', 'de', 'fr-FR', 'it', 'nl', 'pl', 'pt-PT'));
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_certificate_language_known;
ALTER TABLE organization
  ADD CONSTRAINT organization_certificate_language_known
  CHECK (certificate_language IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));
ALTER TABLE customer DROP CONSTRAINT IF EXISTS customer_certificate_language_known;
ALTER TABLE customer
  ADD CONSTRAINT customer_certificate_language_known
  CHECK (certificate_language IS NULL OR certificate_language IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));
ALTER TABLE calibration_job DROP CONSTRAINT IF EXISTS calibration_job_certificate_language_known;
ALTER TABLE calibration_job
  ADD CONSTRAINT calibration_job_certificate_language_known
  CHECK (certificate_language IS NULL OR certificate_language IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));
ALTER TABLE certificate_input DROP CONSTRAINT IF EXISTS certificate_input_language_known;
ALTER TABLE certificate_input
  ADD CONSTRAINT certificate_input_language_known
  CHECK (language IN ('pt-BR', 'en', 'fr-CA', 'es', 'es-MX', 'fr-CA+en', 'de', 'de+en', 'fr-FR', 'fr-FR+en', 'it', 'it+en', 'nl', 'nl+en', 'pl', 'pl+en', 'pt-PT', 'pt-PT+en'));
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_country_iso;
ALTER TABLE organization
  ADD CONSTRAINT organization_country_iso CHECK (country IS NULL OR country ~ '^[A-Z]{2}$');
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_enabled_modules_array;
ALTER TABLE organization
  ADD CONSTRAINT organization_enabled_modules_array CHECK (jsonb_typeof(enabled_modules) = 'array');
ALTER TABLE organization_unit DROP CONSTRAINT IF EXISTS organization_unit_country_iso;
ALTER TABLE organization_unit
  ADD CONSTRAINT organization_unit_country_iso CHECK (country IS NULL OR country ~ '^[A-Z]{2}$');
ALTER TABLE customer DROP CONSTRAINT IF EXISTS customer_country_iso;
ALTER TABLE customer
  ADD CONSTRAINT customer_country_iso CHECK (country IS NULL OR country ~ '^[A-Z]{2}$');
ALTER TABLE supplier DROP CONSTRAINT IF EXISTS supplier_country_iso;
ALTER TABLE supplier
  ADD CONSTRAINT supplier_country_iso CHECK (country IS NULL OR country ~ '^[A-Z]{2}$');
ALTER TABLE party_identifier DROP CONSTRAINT IF EXISTS party_identifier_owner_check;
ALTER TABLE party_identifier
  ADD CONSTRAINT party_identifier_owner_check CHECK (
    (owner_kind = 'organization' AND unit_id IS NULL AND customer_id IS NULL AND supplier_id IS NULL)
    OR (owner_kind = 'unit' AND unit_id IS NOT NULL AND customer_id IS NULL AND supplier_id IS NULL)
    OR (owner_kind = 'customer' AND customer_id IS NOT NULL AND unit_id IS NULL AND supplier_id IS NULL)
    OR (owner_kind = 'supplier' AND supplier_id IS NOT NULL AND unit_id IS NULL AND customer_id IS NULL)
  );
ALTER TABLE party_identifier DROP CONSTRAINT IF EXISTS party_identifier_validation_state_known;
ALTER TABLE party_identifier
  ADD CONSTRAINT party_identifier_validation_state_known
  CHECK (validation_state IN ('valid', 'checksum_warning', 'format_warning', 'unchecked'));
ALTER TABLE party_identifier DROP CONSTRAINT IF EXISTS party_identifier_scheme_shape;
ALTER TABLE party_identifier
  ADD CONSTRAINT party_identifier_scheme_shape CHECK (scheme ~ '^[A-Z][A-Z0-9_]*$');
ALTER TABLE party_identifier DROP CONSTRAINT IF EXISTS party_identifier_value_present;
ALTER TABLE party_identifier
  ADD CONSTRAINT party_identifier_value_present CHECK (btrim(value) <> '' AND btrim(display) <> '');
ALTER TABLE party_identifier DROP CONSTRAINT IF EXISTS party_identifier_issuing_country_iso;
ALTER TABLE party_identifier
  ADD CONSTRAINT party_identifier_issuing_country_iso CHECK (issuing_country IS NULL OR issuing_country ~ '^[A-Z]{2}$');
CREATE UNIQUE INDEX IF NOT EXISTS party_identifier_owner_scheme_value_uidx
  ON party_identifier (organization_id, owner_kind, coalesce(unit_id, customer_id, supplier_id, 0), scheme, value);
CREATE UNIQUE INDEX IF NOT EXISTS party_identifier_owner_primary_uidx
  ON party_identifier (organization_id, owner_kind, coalesce(unit_id, customer_id, supplier_id, 0))
  WHERE is_primary;
ALTER TABLE legal_metrology_authorization DROP CONSTRAINT IF EXISTS legal_metrology_authorization_kind_shape;
ALTER TABLE legal_metrology_authorization
  ADD CONSTRAINT legal_metrology_authorization_kind_shape CHECK (kind ~ '^[A-Z][A-Z0-9_]*$');
ALTER TABLE legal_metrology_authorization DROP CONSTRAINT IF EXISTS legal_metrology_authorization_capabilities_array;
ALTER TABLE legal_metrology_authorization
  ADD CONSTRAINT legal_metrology_authorization_capabilities_array CHECK (jsonb_typeof(capabilities) = 'array');
ALTER TABLE legal_metrology_authorization DROP CONSTRAINT IF EXISTS legal_metrology_authorization_validity_order;
ALTER TABLE legal_metrology_authorization
  ADD CONSTRAINT legal_metrology_authorization_validity_order CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_from <= valid_until);
ALTER TABLE legal_metrology_authorization DROP CONSTRAINT IF EXISTS legal_metrology_authorization_instrument_categories_known;
ALTER TABLE legal_metrology_authorization
  ADD CONSTRAINT legal_metrology_authorization_instrument_categories_known CHECK (jsonb_typeof(instrument_categories) = 'array' AND instrument_categories <@ '["nawi", "weights"]'::jsonb);
ALTER TABLE customer_contact DROP CONSTRAINT IF EXISTS customer_contact_name_present;
ALTER TABLE customer_contact
  ADD CONSTRAINT customer_contact_name_present CHECK (anonymised_at IS NOT NULL OR btrim(coalesce(name, '')) <> '');
ALTER TABLE customer_contact DROP CONSTRAINT IF EXISTS customer_contact_anonymised_cleared;
ALTER TABLE customer_contact
  ADD CONSTRAINT customer_contact_anonymised_cleared CHECK (anonymised_at IS NULL OR (name IS NULL AND email IS NULL AND phone IS NULL AND job_title IS NULL AND marketing_status IS NULL AND marketing_basis IS NULL AND marketing_recorded_at IS NULL));
ALTER TABLE customer_contact DROP CONSTRAINT IF EXISTS customer_contact_marketing_status_known;
ALTER TABLE customer_contact
  ADD CONSTRAINT customer_contact_marketing_status_known CHECK (marketing_status IS NULL OR marketing_status IN ('granted', 'withdrawn', 'refused'));
ALTER TABLE customer_contact DROP CONSTRAINT IF EXISTS customer_contact_marketing_basis_known;
ALTER TABLE customer_contact
  ADD CONSTRAINT customer_contact_marketing_basis_known CHECK (marketing_basis IS NULL OR marketing_basis IN ('consent', 'existing_customer', 'legitimate_interest', 'implied_purchase', 'implied_inquiry'));
ALTER TABLE customer_contact_consent DROP CONSTRAINT IF EXISTS customer_contact_consent_status_known;
ALTER TABLE customer_contact_consent
  ADD CONSTRAINT customer_contact_consent_status_known CHECK (status IN ('granted', 'withdrawn', 'refused'));
ALTER TABLE customer_contact_consent DROP CONSTRAINT IF EXISTS customer_contact_consent_basis_known;
ALTER TABLE customer_contact_consent
  ADD CONSTRAINT customer_contact_consent_basis_known CHECK (basis IS NULL OR basis IN ('consent', 'existing_customer', 'legitimate_interest', 'implied_purchase', 'implied_inquiry'));
ALTER TABLE customer_contact_consent DROP CONSTRAINT IF EXISTS customer_contact_consent_source_known;
ALTER TABLE customer_contact_consent
  ADD CONSTRAINT customer_contact_consent_source_known CHECK (source IN ('form', 'portal', 'email_reply', 'phone', 'in_person', 'unsubscribe_link', 'import'));
ALTER TABLE legal_hold DROP CONSTRAINT IF EXISTS legal_hold_subject_kind_known;
ALTER TABLE legal_hold
  ADD CONSTRAINT legal_hold_subject_kind_known CHECK (subject_kind IN ('customer', 'customer_contact', 'portal_user', 'service_order'));
ALTER TABLE legal_hold DROP CONSTRAINT IF EXISTS legal_hold_reason_present;
ALTER TABLE legal_hold
  ADD CONSTRAINT legal_hold_reason_present CHECK (btrim(reason) <> '');
ALTER TABLE legal_hold DROP CONSTRAINT IF EXISTS legal_hold_release_consistent;
ALTER TABLE legal_hold
  ADD CONSTRAINT legal_hold_release_consistent CHECK ((status = 'released') = (released_at IS NOT NULL));
ALTER TABLE data_subject_request DROP CONSTRAINT IF EXISTS data_subject_request_kind_known;
ALTER TABLE data_subject_request
  ADD CONSTRAINT data_subject_request_kind_known CHECK (kind IN ('access', 'export', 'erasure'));
ALTER TABLE data_subject_request DROP CONSTRAINT IF EXISTS data_subject_request_subject_kind_known;
ALTER TABLE data_subject_request
  ADD CONSTRAINT data_subject_request_subject_kind_known CHECK (subject_kind IN ('customer_contact', 'portal_user'));
ALTER TABLE data_subject_request DROP CONSTRAINT IF EXISTS data_subject_request_settled_consistent;
ALTER TABLE data_subject_request
  ADD CONSTRAINT data_subject_request_settled_consistent CHECK ((status = 'completed') = (completed_at IS NOT NULL) AND (status = 'rejected') = (rejected_at IS NOT NULL));
ALTER TABLE retention_policy DROP CONSTRAINT IF EXISTS retention_policy_years_range;
ALTER TABLE retention_policy
  ADD CONSTRAINT retention_policy_years_range CHECK (years IS NULL OR years BETWEEN 1 AND 100);
ALTER TABLE retention_policy DROP CONSTRAINT IF EXISTS retention_policy_record_class_known;
ALTER TABLE retention_policy
  ADD CONSTRAINT retention_policy_record_class_known CHECK (record_class IN ('calibration_records', 'raw_data', 'billing_documents', 'quotes', 'service_orders', 'customer_contacts', 'audit_trail', 'portal_accounts', 'communications'));
ALTER TABLE retention_sweep_run DROP CONSTRAINT IF EXISTS retention_sweep_run_mode_known;
ALTER TABLE retention_sweep_run
  ADD CONSTRAINT retention_sweep_run_mode_known CHECK (mode IN ('report', 'apply'));
ALTER TABLE asset_model_approval DROP CONSTRAINT IF EXISTS asset_model_approval_kind_shape;
ALTER TABLE asset_model_approval
  ADD CONSTRAINT asset_model_approval_kind_shape CHECK (kind ~ '^[A-Z][A-Z0-9_]*$');
ALTER TABLE asset_model_approval DROP CONSTRAINT IF EXISTS asset_model_approval_number_present;
ALTER TABLE asset_model_approval
  ADD CONSTRAINT asset_model_approval_number_present CHECK (btrim(number) <> '');
ALTER TABLE asset_model_approval DROP CONSTRAINT IF EXISTS asset_model_approval_url_https;
ALTER TABLE asset_model_approval
  ADD CONSTRAINT asset_model_approval_url_https CHECK (url IS NULL OR url ~ '^https://\S+$');
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_billing_mentions_object;
ALTER TABLE organization
  ADD CONSTRAINT organization_billing_mentions_object CHECK (jsonb_typeof(billing_mentions) = 'object');
ALTER TABLE customer DROP CONSTRAINT IF EXISTS customer_party_kind_known;
ALTER TABLE customer
  ADD CONSTRAINT customer_party_kind_known CHECK (party_kind IS NULL OR party_kind IN ('company', 'person', 'public_body'));
ALTER TABLE customer DROP CONSTRAINT IF EXISTS customer_tax_treatment_known;
ALTER TABLE customer
  ADD CONSTRAINT customer_tax_treatment_known CHECK (tax_treatment IN ('auto', 'standard', 'reverse_charge', 'zero_rated', 'exempt'));
ALTER TABLE billing_document DROP CONSTRAINT IF EXISTS billing_document_tax_treatment_known;
ALTER TABLE billing_document
  ADD CONSTRAINT billing_document_tax_treatment_known CHECK (tax_treatment IN ('none', 'domestic', 'reverse_charge', 'export', 'exempt'));
ALTER TABLE billing_document DROP CONSTRAINT IF EXISTS billing_document_tax_cents_nonnegative;
ALTER TABLE billing_document
  ADD CONSTRAINT billing_document_tax_cents_nonnegative CHECK (tax_cents >= 0);
ALTER TABLE billing_document DROP CONSTRAINT IF EXISTS billing_document_tax_currency_shape;
ALTER TABLE billing_document
  ADD CONSTRAINT billing_document_tax_currency_shape CHECK (
    (tax_currency IS NULL AND tax_currency_rate IS NULL AND tax_currency_tax_cents IS NULL)
    OR (tax_currency ~ '^[A-Z]{3}$' AND (tax_currency_rate IS NULL OR tax_currency_rate > 0))
  );
ALTER TABLE billing_document DROP CONSTRAINT IF EXISTS billing_document_legal_mentions_array;
ALTER TABLE billing_document
  ADD CONSTRAINT billing_document_legal_mentions_array CHECK (jsonb_typeof(legal_mentions) = 'array');
ALTER TABLE billing_document_tax_line DROP CONSTRAINT IF EXISTS billing_document_tax_line_type_known;
ALTER TABLE billing_document_tax_line
  ADD CONSTRAINT billing_document_tax_line_type_known CHECK (tax_type IN ('VAT', 'GST', 'HST', 'PST', 'QST', 'IVA', 'US_SALES_TAX'));
ALTER TABLE billing_document_tax_line DROP CONSTRAINT IF EXISTS billing_document_tax_line_category_known;
ALTER TABLE billing_document_tax_line
  ADD CONSTRAINT billing_document_tax_line_category_known CHECK (category IN ('standard', 'zero_rated', 'exempt', 'reverse_charge', 'outside_scope'));
ALTER TABLE billing_document_tax_line DROP CONSTRAINT IF EXISTS billing_document_tax_line_rate_bounds;
ALTER TABLE billing_document_tax_line
  ADD CONSTRAINT billing_document_tax_line_rate_bounds CHECK (
    rate_percent >= 0 AND rate_percent <= 100 AND (category = 'standard' OR rate_percent = 0)
  );
ALTER TABLE billing_document_tax_line DROP CONSTRAINT IF EXISTS billing_document_tax_line_amounts_nonnegative;
ALTER TABLE billing_document_tax_line
  ADD CONSTRAINT billing_document_tax_line_amounts_nonnegative CHECK (base_cents >= 0 AND tax_cents >= 0);
ALTER TABLE organization_tax_registration DROP CONSTRAINT IF EXISTS organization_tax_registration_country_iso;
ALTER TABLE organization_tax_registration
  ADD CONSTRAINT organization_tax_registration_country_iso CHECK (country ~ '^[A-Z]{2}$');
ALTER TABLE organization_tax_registration DROP CONSTRAINT IF EXISTS organization_tax_registration_type_known;
ALTER TABLE organization_tax_registration
  ADD CONSTRAINT organization_tax_registration_type_known CHECK (tax_type IN ('VAT', 'GST', 'HST', 'PST', 'QST', 'IVA', 'US_SALES_TAX'));
ALTER TABLE organization_tax_registration DROP CONSTRAINT IF EXISTS organization_tax_registration_rate_bounds;
ALTER TABLE organization_tax_registration
  ADD CONSTRAINT organization_tax_registration_rate_bounds CHECK (rate_percent IS NULL OR (rate_percent >= 0 AND rate_percent <= 100));
ALTER TABLE customer_tax_exemption DROP CONSTRAINT IF EXISTS customer_tax_exemption_jurisdiction_shape;
ALTER TABLE customer_tax_exemption
  ADD CONSTRAINT customer_tax_exemption_jurisdiction_shape CHECK (jurisdiction ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$');
ALTER TABLE customer_tax_exemption DROP CONSTRAINT IF EXISTS customer_tax_exemption_certificate_present;
ALTER TABLE customer_tax_exemption
  ADD CONSTRAINT customer_tax_exemption_certificate_present CHECK (btrim(certificate_number) <> '');
ALTER TABLE customer_tax_exemption DROP CONSTRAINT IF EXISTS customer_tax_exemption_validity_order;
ALTER TABLE customer_tax_exemption
  ADD CONSTRAINT customer_tax_exemption_validity_order CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_from <= valid_until);
ALTER TABLE member DROP CONSTRAINT IF EXISTS member_role_known;
ALTER TABLE member
  ADD CONSTRAINT member_role_known CHECK (role ~ '^(owner|admin|technician|operator|member)(,(owner|admin|technician|operator|member))*$');
ALTER TABLE invitation DROP CONSTRAINT IF EXISTS invitation_role_known;
ALTER TABLE invitation
  ADD CONSTRAINT invitation_role_known CHECK (role IS NULL OR role ~ '^(owner|admin|technician|operator|member)(,(owner|admin|technician|operator|member))*$');
ALTER TABLE portal_export_job DROP CONSTRAINT IF EXISTS portal_export_job_one_target;
ALTER TABLE portal_export_job
  ADD CONSTRAINT portal_export_job_one_target CHECK (num_nonnulls(customer_id, customer_group_id) = 1);
CREATE OR REPLACE FUNCTION calibra_org_purge_allowed()
RETURNS boolean
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT public.calibra_session_is_owner()
     AND (public.calibra_history_rewrite_allowed()
          OR coalesce(current_setting('calibra.allow_org_purge', true), '') = 'on')
$$;
CREATE OR REPLACE FUNCTION calibra_organization_delete_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF calibra_org_purge_allowed() THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'organization % (%): a laboratory cannot be hard-deleted',
    OLD.id, OLD.slug
    USING ERRCODE = 'P0001',
          TABLE = TG_TABLE_NAME,
          HINT = 'Soft-delete it (organization.deleted_at); only the records purge job removes the row, after the retention period.';
END
$$;
DROP TRIGGER IF EXISTS organization_lab_delete_guard ON public.organization;
CREATE TRIGGER organization_lab_delete_guard
  BEFORE DELETE ON public.organization
  FOR EACH ROW EXECUTE FUNCTION calibra_organization_delete_guard();
CREATE OR REPLACE FUNCTION calibra_retain_until(org_id text, record_date timestamp)
RETURNS timestamp
LANGUAGE sql STABLE
AS $$
  SELECT record_date + make_interval(
    years => coalesce(
      (SELECT o.retention_years FROM public.organization o WHERE o.id = org_id),
      10
    )
  )
$$;
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'asset_audit_log',
    'asset_oot_audit_log',
    'authorized_signatory_audit_log',
    'calibration_request_audit_log',
    'control_chart_audit_log',
    'corrective_action_audit_log',
    'customer_audit_log',
    'job_audit_log',
    'method_audit_log',
    'non_conformance_audit_log',
    'personnel_competence_audit_log',
    'proficiency_test_audit_log',
    'reference_standard_audit_log',
    'service_audit_log',
    'training_record_audit_log',
    'visit_audit_log'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
       WHERE conrelid = to_regclass(format('public.%I', t))
         AND conname = left(t || '_organization_id_required', 63)
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (organization_id IS NOT NULL) NOT VALID',
        t, left(t || '_organization_id_required', 63));
    END IF;
  END LOOP;
END
$$;

-- BEGIN generated: calibra_calibration_job_status_guard
CREATE OR REPLACE FUNCTION calibra_calibration_job_status_guard()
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
    IF NEW.status IN ('DRAFT') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal job creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A calibration job is created in DRAFT and walks the state machine.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DRAFT', 'IN_PROGRESS'),
    ('DRAFT', 'REVIEW'),
    ('IN_PROGRESS', 'REVIEW'),
    ('REJECTED', 'REVIEW'),
    ('REVIEW', 'REJECTED'),
    ('RENDER_FAILED', 'REJECTED'),
    ('REVIEW', 'GENERATING_PDF'),
    ('GENERATING_PDF', 'APPROVED'),
    ('GENERATING_PDF', 'RENDER_FAILED'),
    ('RENDER_FAILED', 'GENERATING_PDF'),
    ('GENERATING_PDF', 'REVIEW'),
    ('DRAFT', 'CANCELED'),
    ('IN_PROGRESS', 'CANCELED'),
    ('REVIEW', 'CANCELED'),
    ('REJECTED', 'CANCELED'),
    ('APPROVED', 'SUPERSEDED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal job transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the job with the lifecycle commands (packages/schemas job-transitions.ts); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_calibration_job_status_guard
DROP TRIGGER IF EXISTS calibration_job_status_transition_guard ON public.calibration_job;
CREATE TRIGGER calibration_job_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.calibration_job
  FOR EACH ROW EXECUTE FUNCTION calibra_calibration_job_status_guard();
CREATE OR REPLACE FUNCTION calibra_certificate_input_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  job_status text;
BEGIN
  IF calibra_history_rewrite_allowed() THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    SELECT status INTO job_status FROM public.calibration_job WHERE id = OLD.job_id;
    IF job_status = 'REVIEW' THEN
      RETURN OLD;
    END IF;
  END IF;

  RAISE EXCEPTION 'certificate_input row % (job %): the frozen certificate input is immutable: % is not allowed',
    OLD.id, OLD.job_id, TG_OP
    USING ERRCODE = 'P0001',
          TABLE = TG_TABLE_NAME,
          HINT = 'The input of an approved certificate is frozen; amend the job instead of editing it.';
END
$$;
DROP TRIGGER IF EXISTS certificate_input_immutable_guard ON public.certificate_input;
CREATE TRIGGER certificate_input_immutable_guard
  BEFORE UPDATE OR DELETE ON public.certificate_input
  FOR EACH ROW EXECUTE FUNCTION calibra_certificate_input_guard();

-- BEGIN verbatim: sync_change_log_functions
CREATE OR REPLACE FUNCTION calibra_sync_change_log_append(
  p_organization_id text,
  p_entity_type text,
  p_entity_id integer,
  p_op text,
  p_unit_id integer
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_organization_id IS NULL OR p_entity_id IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO public.sync_change_log (organization_id, entity_type, entity_id, op, unit_id)
  SELECT p_organization_id, p_entity_type, p_entity_id, p_op, p_unit_id
  WHERE EXISTS (SELECT 1 FROM public.organization o WHERE o.id = p_organization_id)
    AND NOT EXISTS (
    SELECT 1 FROM public.sync_change_log existing
    WHERE existing.organization_id = p_organization_id
      AND existing.xid = pg_current_xact_id()
      AND existing.entity_type = p_entity_type
      AND existing.entity_id = p_entity_id
      AND existing.op = p_op
      AND existing.unit_id IS NOT DISTINCT FROM p_unit_id
  );
END
$$;

CREATE OR REPLACE FUNCTION calibra_sync_change_log()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_entity text := TG_ARGV[0];
  v_old_org text;
  v_new_org text;
  v_old_unit integer;
  v_new_unit integer;
  v_old_id integer;
  v_new_id integer;
  v_old_visible boolean := true;
  v_new_visible boolean := true;
BEGIN
  IF TG_TABLE_NAME = 'asset_type' THEN
    IF TG_OP = 'DELETE' THEN
      v_new_id := OLD.id;
    ELSE
      v_new_id := NEW.id;
    END IF;
    INSERT INTO public.sync_change_log (organization_id, entity_type, entity_id, op, unit_id)
    SELECT o.id, v_entity, v_new_id, CASE WHEN TG_OP = 'DELETE' THEN 'delete' ELSE 'upsert' END, NULL
    FROM public.organization o
    WHERE NOT EXISTS (
      SELECT 1 FROM public.sync_change_log existing
      WHERE existing.organization_id = o.id
        AND existing.xid = pg_current_xact_id()
        AND existing.entity_type = v_entity
        AND existing.entity_id = v_new_id
        AND existing.op = CASE WHEN TG_OP = 'DELETE' THEN 'delete' ELSE 'upsert' END
    );
    RETURN NULL;
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    CASE TG_TABLE_NAME
      WHEN 'customer' THEN
        v_old_org := OLD.lab_organization_id; v_old_id := OLD.id;
      WHEN 'asset' THEN
        v_old_org := OLD.lab_organization_id; v_old_unit := OLD.unit_id; v_old_id := OLD.id;
      WHEN 'calibration_method' THEN
        v_old_org := OLD.organization_id; v_old_id := OLD.id;
        v_old_visible := OLD.status = 'PUBLISHED';
      WHEN 'mass_composition_profile' THEN
        v_old_org := OLD.organization_id; v_old_id := OLD.id;
      WHEN 'reference_standard_certificate_document' THEN
        v_old_org := OLD.organization_id; v_old_unit := OLD.unit_id; v_old_id := OLD.standard_id;
      ELSE
        v_old_org := OLD.organization_id; v_old_unit := OLD.unit_id; v_old_id := OLD.id;
    END CASE;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    CASE TG_TABLE_NAME
      WHEN 'customer' THEN
        v_new_org := NEW.lab_organization_id; v_new_id := NEW.id;
      WHEN 'asset' THEN
        v_new_org := NEW.lab_organization_id; v_new_unit := NEW.unit_id; v_new_id := NEW.id;
      WHEN 'calibration_method' THEN
        v_new_org := NEW.organization_id; v_new_id := NEW.id;
        v_new_visible := NEW.status = 'PUBLISHED';
      WHEN 'mass_composition_profile' THEN
        v_new_org := NEW.organization_id; v_new_id := NEW.id;
      WHEN 'reference_standard_certificate_document' THEN
        v_new_org := NEW.organization_id; v_new_unit := NEW.unit_id; v_new_id := NEW.standard_id;
      ELSE
        v_new_org := NEW.organization_id; v_new_unit := NEW.unit_id; v_new_id := NEW.id;
    END CASE;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF TG_TABLE_NAME = 'reference_standard_certificate_document' THEN
      PERFORM calibra_sync_change_log_append(v_old_org, v_entity, v_old_id, 'upsert', v_old_unit);
    ELSIF v_old_visible THEN
      PERFORM calibra_sync_change_log_append(v_old_org, v_entity, v_old_id, 'delete', v_old_unit);
    END IF;
    RETURN NULL;
  END IF;

  IF v_new_visible THEN
    PERFORM calibra_sync_change_log_append(v_new_org, v_entity, v_new_id, 'upsert', v_new_unit);
  END IF;
  IF TG_OP = 'UPDATE'
     AND v_old_visible
     AND (v_old_org IS DISTINCT FROM v_new_org
          OR v_old_unit IS DISTINCT FROM v_new_unit
          OR v_old_id IS DISTINCT FROM v_new_id
          OR NOT v_new_visible) THEN
    PERFORM calibra_sync_change_log_append(v_old_org, v_entity, v_old_id, 'delete', v_old_unit);
  END IF;
  RETURN NULL;
END
$$;
-- END verbatim: sync_change_log_functions
-- BEGIN verbatim: sync_change_log_triggers
DROP TRIGGER IF EXISTS sync_change_log_asset_type_write ON public.asset_type;
CREATE TRIGGER sync_change_log_asset_type_write
  AFTER INSERT OR DELETE ON public.asset_type
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('asset_type');
DROP TRIGGER IF EXISTS sync_change_log_asset_type_update ON public.asset_type;
CREATE TRIGGER sync_change_log_asset_type_update
  AFTER UPDATE ON public.asset_type
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('asset_type');
DROP TRIGGER IF EXISTS sync_change_log_customer_write ON public.customer;
CREATE TRIGGER sync_change_log_customer_write
  AFTER INSERT OR DELETE ON public.customer
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('customer');
DROP TRIGGER IF EXISTS sync_change_log_customer_update ON public.customer;
CREATE TRIGGER sync_change_log_customer_update
  AFTER UPDATE ON public.customer
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('customer');
DROP TRIGGER IF EXISTS sync_change_log_asset_write ON public.asset;
CREATE TRIGGER sync_change_log_asset_write
  AFTER INSERT OR DELETE ON public.asset
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('asset');
DROP TRIGGER IF EXISTS sync_change_log_asset_update ON public.asset;
CREATE TRIGGER sync_change_log_asset_update
  AFTER UPDATE ON public.asset
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('asset');
DROP TRIGGER IF EXISTS sync_change_log_service_write ON public.service;
CREATE TRIGGER sync_change_log_service_write
  AFTER INSERT OR DELETE ON public.service
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('service');
DROP TRIGGER IF EXISTS sync_change_log_service_update ON public.service;
CREATE TRIGGER sync_change_log_service_update
  AFTER UPDATE ON public.service
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('service');
DROP TRIGGER IF EXISTS sync_change_log_reference_standard_write ON public.reference_standard;
CREATE TRIGGER sync_change_log_reference_standard_write
  AFTER INSERT OR DELETE ON public.reference_standard
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('reference_standard');
DROP TRIGGER IF EXISTS sync_change_log_reference_standard_update ON public.reference_standard;
CREATE TRIGGER sync_change_log_reference_standard_update
  AFTER UPDATE ON public.reference_standard
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('reference_standard');
DROP TRIGGER IF EXISTS sync_change_log_reference_standard_certificate_document_write ON public.reference_standard_certificate_document;
CREATE TRIGGER sync_change_log_reference_standard_certificate_document_write
  AFTER INSERT OR DELETE ON public.reference_standard_certificate_document
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('reference_standard');
DROP TRIGGER IF EXISTS sync_change_log_reference_standard_certificate_document_update ON public.reference_standard_certificate_document;
CREATE TRIGGER sync_change_log_reference_standard_certificate_document_update
  AFTER UPDATE ON public.reference_standard_certificate_document
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('reference_standard');
DROP TRIGGER IF EXISTS sync_change_log_environmental_limits_write ON public.environmental_limits;
CREATE TRIGGER sync_change_log_environmental_limits_write
  AFTER INSERT OR DELETE ON public.environmental_limits
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('environmental_limit');
DROP TRIGGER IF EXISTS sync_change_log_environmental_limits_update ON public.environmental_limits;
CREATE TRIGGER sync_change_log_environmental_limits_update
  AFTER UPDATE ON public.environmental_limits
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('environmental_limit');
DROP TRIGGER IF EXISTS sync_change_log_calibration_job_write ON public.calibration_job;
CREATE TRIGGER sync_change_log_calibration_job_write
  AFTER INSERT OR DELETE ON public.calibration_job
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('calibration_job');
DROP TRIGGER IF EXISTS sync_change_log_calibration_job_update ON public.calibration_job;
CREATE TRIGGER sync_change_log_calibration_job_update
  AFTER UPDATE ON public.calibration_job
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('calibration_job');
DROP TRIGGER IF EXISTS sync_change_log_service_order_write ON public.service_order;
CREATE TRIGGER sync_change_log_service_order_write
  AFTER INSERT OR DELETE ON public.service_order
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('service_order');
DROP TRIGGER IF EXISTS sync_change_log_service_order_update ON public.service_order;
CREATE TRIGGER sync_change_log_service_order_update
  AFTER UPDATE ON public.service_order
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('service_order');
DROP TRIGGER IF EXISTS sync_change_log_calibration_method_write ON public.calibration_method;
CREATE TRIGGER sync_change_log_calibration_method_write
  AFTER INSERT OR DELETE ON public.calibration_method
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('published_method');
DROP TRIGGER IF EXISTS sync_change_log_calibration_method_update ON public.calibration_method;
CREATE TRIGGER sync_change_log_calibration_method_update
  AFTER UPDATE ON public.calibration_method
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('published_method');
DROP TRIGGER IF EXISTS sync_change_log_mass_composition_profile_write ON public.mass_composition_profile;
CREATE TRIGGER sync_change_log_mass_composition_profile_write
  AFTER INSERT OR DELETE ON public.mass_composition_profile
  FOR EACH ROW EXECUTE FUNCTION calibra_sync_change_log('mass_composition_profile');
DROP TRIGGER IF EXISTS sync_change_log_mass_composition_profile_update ON public.mass_composition_profile;
CREATE TRIGGER sync_change_log_mass_composition_profile_update
  AFTER UPDATE ON public.mass_composition_profile
  FOR EACH ROW WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION calibra_sync_change_log('mass_composition_profile');
-- END verbatim: sync_change_log_triggers
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'calibra_app') THEN
    BEGIN
      CREATE ROLE calibra_app NOLOGIN;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE EXCEPTION 'calibra: the role calibra_app does not exist and % may not create it (CREATEROLE is missing). An administrator runs CREATE ROLE calibra_app NOLOGIN; once, then this migration is run again. See DEPLOYMENT.md, "Row-level security".', current_user
        USING ERRCODE = 'insufficient_privilege';
    END;
  END IF;
END
$$;
DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO calibra_app', current_database());
END
$$;
GRANT USAGE ON SCHEMA public TO calibra_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO calibra_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO calibra_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO calibra_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO calibra_app;

-- BEGIN generated: calibra_evidence_grants
REVOKE UPDATE, DELETE, TRUNCATE ON public."accredited_scope_line_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."asset_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."asset_oot_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."authorized_signatory_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."automatic_send_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."calibration_request_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."certificate_numbering_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."certificate_release_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."control_chart_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."corrective_action_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."customer_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."financial_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."integration_event_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."issued_certificate_snapshot" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."issued_certificate_status_event" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."job_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."mark_event" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."method_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."non_conformance_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."organization_api_key_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."organization_compliance_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."organization_event_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."personnel_competence_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."platform_event_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."proficiency_test_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."record_comment" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."reference_standard_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."reference_standard_calibration" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."service_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."service_order_event_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."training_record_audit_log" FROM calibra_app;
REVOKE UPDATE, DELETE, TRUNCATE ON public."visit_audit_log" FROM calibra_app;
REVOKE UPDATE, TRUNCATE ON public."certificate_input" FROM calibra_app;
-- END generated: calibra_evidence_grants

-- BEGIN generated: calibra_read_only_global_grants
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."inmetro_catalog_sync_run" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."inmetro_type_approval" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_brand" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_manufacturer" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_model" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_model_approval" FROM calibra_app;
-- END generated: calibra_read_only_global_grants

-- BEGIN generated: calibra_rls_tenant_isolation
ALTER TABLE public."accounting_contact_link" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."accounting_contact_link";
CREATE POLICY tenant_isolation ON public."accounting_contact_link" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."accredited_scope_line" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."accredited_scope_line";
CREATE POLICY tenant_isolation ON public."accredited_scope_line" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."accredited_scope_line_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."accredited_scope_line_audit_log";
CREATE POLICY tenant_isolation ON public."accredited_scope_line_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."asset" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."asset";
CREATE POLICY tenant_isolation ON public."asset" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."asset_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."asset_audit_log";
CREATE POLICY tenant_isolation ON public."asset_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."asset_model_approval" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."asset_model_approval";
CREATE POLICY tenant_isolation ON public."asset_model_approval" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."asset_model_sealing_point" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."asset_model_sealing_point";
CREATE POLICY tenant_isolation ON public."asset_model_sealing_point" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."asset_oot_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."asset_oot_audit_log";
CREATE POLICY tenant_isolation ON public."asset_oot_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."asset_oot_event" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."asset_oot_event";
CREATE POLICY tenant_isolation ON public."asset_oot_event" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."asset_oot_impact_assessment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."asset_oot_impact_assessment";
CREATE POLICY tenant_isolation ON public."asset_oot_impact_assessment" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."authorized_signatory" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."authorized_signatory";
CREATE POLICY tenant_isolation ON public."authorized_signatory" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."authorized_signatory_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."authorized_signatory_audit_log";
CREATE POLICY tenant_isolation ON public."authorized_signatory_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."automatic_send_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."automatic_send_audit_log";
CREATE POLICY tenant_isolation ON public."automatic_send_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."automatic_send_open_order" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."automatic_send_open_order";
CREATE POLICY tenant_isolation ON public."automatic_send_open_order" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."automatic_send_rule" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."automatic_send_rule";
CREATE POLICY tenant_isolation ON public."automatic_send_rule" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_credit_note" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_credit_note";
CREATE POLICY tenant_isolation ON public."billing_credit_note" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_credit_note_item" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_credit_note_item";
CREATE POLICY tenant_isolation ON public."billing_credit_note_item" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_credit_note_tax_line" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_credit_note_tax_line";
CREATE POLICY tenant_isolation ON public."billing_credit_note_tax_line" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_document" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_document";
CREATE POLICY tenant_isolation ON public."billing_document" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_document_item" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_document_item";
CREATE POLICY tenant_isolation ON public."billing_document_item" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_document_tax_line" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_document_tax_line";
CREATE POLICY tenant_isolation ON public."billing_document_tax_line" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_group" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_group";
CREATE POLICY tenant_isolation ON public."billing_group" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."billing_group_service_order" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."billing_group_service_order";
CREATE POLICY tenant_isolation ON public."billing_group_service_order" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."calibration_job" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."calibration_job";
CREATE POLICY tenant_isolation ON public."calibration_job" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."calibration_method" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."calibration_method";
CREATE POLICY tenant_isolation ON public."calibration_method" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."calibration_request" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."calibration_request";
CREATE POLICY tenant_isolation ON public."calibration_request" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."calibration_request_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."calibration_request_audit_log";
CREATE POLICY tenant_isolation ON public."calibration_request_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."calibration_request_item" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."calibration_request_item";
CREATE POLICY tenant_isolation ON public."calibration_request_item" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."calibration_visit" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."calibration_visit";
CREATE POLICY tenant_isolation ON public."calibration_visit" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."certificate_input" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."certificate_input";
CREATE POLICY tenant_isolation ON public."certificate_input" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."certificate_numbering_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."certificate_numbering_audit_log";
CREATE POLICY tenant_isolation ON public."certificate_numbering_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."certificate_numbering_profile" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."certificate_numbering_profile";
CREATE POLICY tenant_isolation ON public."certificate_numbering_profile" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."certificate_numbering_sequence" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."certificate_numbering_sequence";
CREATE POLICY tenant_isolation ON public."certificate_numbering_sequence" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."certificate_release" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."certificate_release";
CREATE POLICY tenant_isolation ON public."certificate_release" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."certificate_release_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."certificate_release_audit_log";
CREATE POLICY tenant_isolation ON public."certificate_release_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."certificate_release_policy" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."certificate_release_policy";
CREATE POLICY tenant_isolation ON public."certificate_release_policy" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."check_standard_reading" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."check_standard_reading";
CREATE POLICY tenant_isolation ON public."check_standard_reading" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."commercial_agreement" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."commercial_agreement";
CREATE POLICY tenant_isolation ON public."commercial_agreement" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."commercial_agreement_service_term" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."commercial_agreement_service_term";
CREATE POLICY tenant_isolation ON public."commercial_agreement_service_term" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."commercial_agreement_unit_scope" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."commercial_agreement_unit_scope";
CREATE POLICY tenant_isolation ON public."commercial_agreement_unit_scope" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."control_chart" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."control_chart";
CREATE POLICY tenant_isolation ON public."control_chart" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."control_chart_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."control_chart_audit_log";
CREATE POLICY tenant_isolation ON public."control_chart_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."corrective_action" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."corrective_action";
CREATE POLICY tenant_isolation ON public."corrective_action" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."corrective_action_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."corrective_action_audit_log";
CREATE POLICY tenant_isolation ON public."corrective_action_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."customer" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."customer";
CREATE POLICY tenant_isolation ON public."customer" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."customer_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."customer_audit_log";
CREATE POLICY tenant_isolation ON public."customer_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."customer_contact" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."customer_contact";
CREATE POLICY tenant_isolation ON public."customer_contact" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."customer_contact_consent" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."customer_contact_consent";
CREATE POLICY tenant_isolation ON public."customer_contact_consent" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."customer_group" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."customer_group";
CREATE POLICY tenant_isolation ON public."customer_group" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."customer_portal_access" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."customer_portal_access";
CREATE POLICY tenant_isolation ON public."customer_portal_access" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."customer_tax_exemption" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."customer_tax_exemption";
CREATE POLICY tenant_isolation ON public."customer_tax_exemption" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."data_subject_request" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."data_subject_request";
CREATE POLICY tenant_isolation ON public."data_subject_request" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."einvoice_connection" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."einvoice_connection";
CREATE POLICY tenant_isolation ON public."einvoice_connection" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."einvoice_transmission" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."einvoice_transmission";
CREATE POLICY tenant_isolation ON public."einvoice_transmission" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."environmental_limits" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."environmental_limits";
CREATE POLICY tenant_isolation ON public."environmental_limits" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."financial_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."financial_audit_log";
CREATE POLICY tenant_isolation ON public."financial_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."integration_connection" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."integration_connection";
CREATE POLICY tenant_isolation ON public."integration_connection" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."integration_event_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."integration_event_log";
CREATE POLICY tenant_isolation ON public."integration_event_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."integration_oauth_app" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."integration_oauth_app";
CREATE POLICY tenant_isolation ON public."integration_oauth_app" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."integration_object_link" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."integration_object_link";
CREATE POLICY tenant_isolation ON public."integration_object_link" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."integration_sync_cursor" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."integration_sync_cursor";
CREATE POLICY tenant_isolation ON public."integration_sync_cursor" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."integration_sync_item" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."integration_sync_item";
CREATE POLICY tenant_isolation ON public."integration_sync_item" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."integration_sync_run" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."integration_sync_run";
CREATE POLICY tenant_isolation ON public."integration_sync_run" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."invitation" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."invitation";
CREATE POLICY tenant_isolation ON public."invitation" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."issued_certificate_snapshot" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."issued_certificate_snapshot";
CREATE POLICY tenant_isolation ON public."issued_certificate_snapshot" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."issued_certificate_status_event" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."issued_certificate_status_event";
CREATE POLICY tenant_isolation ON public."issued_certificate_status_event" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."job_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."job_audit_log";
CREATE POLICY tenant_isolation ON public."job_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."job_commercial_snapshot" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."job_commercial_snapshot";
CREATE POLICY tenant_isolation ON public."job_commercial_snapshot" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."job_standard" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."job_standard";
CREATE POLICY tenant_isolation ON public."job_standard" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."lab_account_setup_token" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."lab_account_setup_token";
CREATE POLICY tenant_isolation ON public."lab_account_setup_token" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."laboratory_accreditation" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."laboratory_accreditation";
CREATE POLICY tenant_isolation ON public."laboratory_accreditation" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."legal_hold" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."legal_hold";
CREATE POLICY tenant_isolation ON public."legal_hold" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."legal_metrology_authorization" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."legal_metrology_authorization";
CREATE POLICY tenant_isolation ON public."legal_metrology_authorization" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."list_view" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."list_view";
CREATE POLICY tenant_isolation ON public."list_view" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mark" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mark";
CREATE POLICY tenant_isolation ON public."mark" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mark_accountability" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mark_accountability";
CREATE POLICY tenant_isolation ON public."mark_accountability" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mark_attachment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mark_attachment";
CREATE POLICY tenant_isolation ON public."mark_attachment" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mark_entry" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mark_entry";
CREATE POLICY tenant_isolation ON public."mark_entry" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mark_event" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mark_event";
CREATE POLICY tenant_isolation ON public."mark_event" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mark_lot" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mark_lot";
CREATE POLICY tenant_isolation ON public."mark_lot" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mark_notice" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mark_notice";
CREATE POLICY tenant_isolation ON public."mark_notice" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."mass_composition_profile" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."mass_composition_profile";
CREATE POLICY tenant_isolation ON public."mass_composition_profile" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."material" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."material";
CREATE POLICY tenant_isolation ON public."material" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."member" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."member";
CREATE POLICY tenant_isolation ON public."member" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."member_unit_assignment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."member_unit_assignment";
CREATE POLICY tenant_isolation ON public."member_unit_assignment" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."method_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."method_audit_log";
CREATE POLICY tenant_isolation ON public."method_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."method_monte_carlo_run" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."method_monte_carlo_run";
CREATE POLICY tenant_isolation ON public."method_monte_carlo_run" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."nfse_document" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."nfse_document";
CREATE POLICY tenant_isolation ON public."nfse_document" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."nfse_document_line" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."nfse_document_line";
CREATE POLICY tenant_isolation ON public."nfse_document_line" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."nfse_fiscal_profile" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."nfse_fiscal_profile";
CREATE POLICY tenant_isolation ON public."nfse_fiscal_profile" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."non_conformance" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."non_conformance";
CREATE POLICY tenant_isolation ON public."non_conformance" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."non_conformance_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."non_conformance_audit_log";
CREATE POLICY tenant_isolation ON public."non_conformance_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."notification" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."notification";
CREATE POLICY tenant_isolation ON public."notification" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."oot_email_outbox" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."oot_email_outbox";
CREATE POLICY tenant_isolation ON public."oot_email_outbox" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."oot_impact_assessment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."oot_impact_assessment";
CREATE POLICY tenant_isolation ON public."oot_impact_assessment" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."oot_notification" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."oot_notification";
CREATE POLICY tenant_isolation ON public."oot_notification" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_api_key" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_api_key";
CREATE POLICY tenant_isolation ON public."organization_api_key" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_api_key_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_api_key_audit_log";
CREATE POLICY tenant_isolation ON public."organization_api_key_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_compliance_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_compliance_audit_log";
CREATE POLICY tenant_isolation ON public."organization_compliance_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_custom_domain" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_custom_domain";
CREATE POLICY tenant_isolation ON public."organization_custom_domain" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_email_domain" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_email_domain";
CREATE POLICY tenant_isolation ON public."organization_email_domain" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_event_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_event_log";
CREATE POLICY tenant_isolation ON public."organization_event_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_integration" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_integration";
CREATE POLICY tenant_isolation ON public."organization_integration" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_signing_certificate" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_signing_certificate";
CREATE POLICY tenant_isolation ON public."organization_signing_certificate" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_tax_registration" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_tax_registration";
CREATE POLICY tenant_isolation ON public."organization_tax_registration" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."organization_unit" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."organization_unit";
CREATE POLICY tenant_isolation ON public."organization_unit" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."party_identifier" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."party_identifier";
CREATE POLICY tenant_isolation ON public."party_identifier" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."payment_receipt" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."payment_receipt";
CREATE POLICY tenant_isolation ON public."payment_receipt" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."personnel_competence" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."personnel_competence";
CREATE POLICY tenant_isolation ON public."personnel_competence" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."personnel_competence_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."personnel_competence_audit_log";
CREATE POLICY tenant_isolation ON public."personnel_competence_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."portal_export_job" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."portal_export_job";
CREATE POLICY tenant_isolation ON public."portal_export_job" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."portal_invitation" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."portal_invitation";
CREATE POLICY tenant_isolation ON public."portal_invitation" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."proficiency_test" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."proficiency_test";
CREATE POLICY tenant_isolation ON public."proficiency_test" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."proficiency_test_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."proficiency_test_audit_log";
CREATE POLICY tenant_isolation ON public."proficiency_test_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."pt_plan_item" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."pt_plan_item";
CREATE POLICY tenant_isolation ON public."pt_plan_item" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."public_api_idempotency_key" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."public_api_idempotency_key";
CREATE POLICY tenant_isolation ON public."public_api_idempotency_key" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."public_api_resource_ref" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."public_api_resource_ref";
CREATE POLICY tenant_isolation ON public."public_api_resource_ref" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."public_api_webhook_delivery" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."public_api_webhook_delivery";
CREATE POLICY tenant_isolation ON public."public_api_webhook_delivery" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."public_api_webhook_subscription" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."public_api_webhook_subscription";
CREATE POLICY tenant_isolation ON public."public_api_webhook_subscription" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."receivable_installment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."receivable_installment";
CREATE POLICY tenant_isolation ON public."receivable_installment" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."record_comment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."record_comment";
CREATE POLICY tenant_isolation ON public."record_comment" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."reference_standard" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."reference_standard";
CREATE POLICY tenant_isolation ON public."reference_standard" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."reference_standard_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."reference_standard_audit_log";
CREATE POLICY tenant_isolation ON public."reference_standard_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."reference_standard_calibration" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."reference_standard_calibration";
CREATE POLICY tenant_isolation ON public."reference_standard_calibration" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."reference_standard_certificate_document" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."reference_standard_certificate_document";
CREATE POLICY tenant_isolation ON public."reference_standard_certificate_document" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."retention_policy" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."retention_policy";
CREATE POLICY tenant_isolation ON public."retention_policy" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."retention_sweep_run" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."retention_sweep_run";
CREATE POLICY tenant_isolation ON public."retention_sweep_run" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."scheduled_email_run" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."scheduled_email_run";
CREATE POLICY tenant_isolation ON public."scheduled_email_run" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."scheduled_notification" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."scheduled_notification";
CREATE POLICY tenant_isolation ON public."scheduled_notification" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service";
CREATE POLICY tenant_isolation ON public."service" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_audit_log";
CREATE POLICY tenant_isolation ON public."service_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_fiscal_code" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_fiscal_code";
CREATE POLICY tenant_isolation ON public."service_fiscal_code" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order";
CREATE POLICY tenant_isolation ON public."service_order" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_asset_snapshot" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_asset_snapshot";
CREATE POLICY tenant_isolation ON public."service_order_asset_snapshot" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_attachment" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_attachment";
CREATE POLICY tenant_isolation ON public."service_order_attachment" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_certificate_link" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_certificate_link";
CREATE POLICY tenant_isolation ON public."service_order_certificate_link" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_delivery_document" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_delivery_document";
CREATE POLICY tenant_isolation ON public."service_order_delivery_document" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_email_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_email_log";
CREATE POLICY tenant_isolation ON public."service_order_email_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_email_outbox" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_email_outbox";
CREATE POLICY tenant_isolation ON public."service_order_email_outbox" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_evaluation" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_evaluation";
CREATE POLICY tenant_isolation ON public."service_order_evaluation" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_event_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_event_log";
CREATE POLICY tenant_isolation ON public."service_order_event_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_execution" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_execution";
CREATE POLICY tenant_isolation ON public."service_order_execution" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_execution_item" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_execution_item";
CREATE POLICY tenant_isolation ON public."service_order_execution_item" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_intake_document" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_intake_document";
CREATE POLICY tenant_isolation ON public."service_order_intake_document" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_numbering_sequence" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_numbering_sequence";
CREATE POLICY tenant_isolation ON public."service_order_numbering_sequence" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_outsourced_cost" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_outsourced_cost";
CREATE POLICY tenant_isolation ON public."service_order_outsourced_cost" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_public_access_token" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_public_access_token";
CREATE POLICY tenant_isolation ON public."service_order_public_access_token" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_quote" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_quote";
CREATE POLICY tenant_isolation ON public."service_order_quote" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_quote_item" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_quote_item";
CREATE POLICY tenant_isolation ON public."service_order_quote_item" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_settings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_settings";
CREATE POLICY tenant_isolation ON public."service_order_settings" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."service_order_tag" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."service_order_tag";
CREATE POLICY tenant_isolation ON public."service_order_tag" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."sso_provider" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."sso_provider";
CREATE POLICY tenant_isolation ON public."sso_provider" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."standard_recall" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."standard_recall";
CREATE POLICY tenant_isolation ON public."standard_recall" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."supplier" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."supplier";
CREATE POLICY tenant_isolation ON public."supplier" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."sync_applied_event" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."sync_applied_event";
CREATE POLICY tenant_isolation ON public."sync_applied_event" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."sync_change_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."sync_change_log";
CREATE POLICY tenant_isolation ON public."sync_change_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."sync_change_log_purge" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."sync_change_log_purge";
CREATE POLICY tenant_isolation ON public."sync_change_log_purge" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."training_record" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."training_record";
CREATE POLICY tenant_isolation ON public."training_record" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."training_record_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."training_record_audit_log";
CREATE POLICY tenant_isolation ON public."training_record_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."visit_audit_log" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."visit_audit_log";
CREATE POLICY tenant_isolation ON public."visit_audit_log" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
ALTER TABLE public."visit_reschedule_request" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON public."visit_reschedule_request";
CREATE POLICY tenant_isolation ON public."visit_reschedule_request" AS PERMISSIVE FOR ALL TO calibra_app
  USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)
  WITH CHECK ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text);
-- END generated: calibra_rls_tenant_isolation

-- BEGIN verbatim: search_candidates
CREATE OR REPLACE FUNCTION calibra_org_trigrams(p_org text, p_texts text[])
RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$
  SELECT coalesce(array_agg(DISTINCT p_org || ':' || t.trigram), '{}')
    FROM unnest(p_texts) AS v(value), unnest(public.show_trgm(v.value)) AS t(trigram)
   WHERE length(t.trigram) = 3 AND strpos(t.trigram, ' ') = 0
$$;
CREATE OR REPLACE FUNCTION calibra_search_candidates(
  p_entity text, p_org text, p_query text, p_limit integer
)
RETURNS integer[]
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET plan_cache_mode = force_custom_plan
SET enable_indexscan = off
SET enable_seqscan = off
AS $$
DECLARE
  v_pattern text := '%' || p_query || '%';
  v_identifier text := upper(regexp_replace(p_query, '[^0-9A-Za-z]', '', 'g'));
  v_trigrams text[];
  v_name_trigrams text[];
  v_ids integer[];
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM NULLIF(current_setting('calibra.organization_id', true), '') THEN
    RAISE EXCEPTION 'calibra: search candidates are read only for the organization of the transaction'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_query IS NULL OR p_query = '' THEN
    RAISE EXCEPTION 'calibra: search candidates need a query and a positive limit'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_entity IS NULL OR p_entity NOT IN ('calibration_job', 'asset', 'asset_code', 'asset_intake', 'customer', 'service_order') THEN
    RAISE EXCEPTION 'calibra: % has no search candidates', p_entity
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_trigrams := calibra_org_trigrams(p_org, ARRAY[p_query]);
  v_name_trigrams := calibra_org_trigrams(p_org, ARRAY[immutable_unaccent(p_query)]);
  IF cardinality(CASE p_entity WHEN 'customer' THEN v_name_trigrams ELSE v_trigrams END) = 0 THEN
    RETURN NULL;
  END IF;
  CASE p_entity
    WHEN 'calibration_job' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT j.id FROM public.calibration_job j
         WHERE j.organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(j.organization_id, ARRAY[j.job_id, j.certificate_name]) @> v_trigrams
           AND (j.job_id ILIKE v_pattern OR j.certificate_name ILIKE v_pattern)
         LIMIT p_limit + 1) s;
    WHEN 'asset' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT a.id FROM public.asset a
         WHERE a.lab_organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(a.lab_organization_id, ARRAY[a.name, a.tag, a.serial_number, a.manufacturer, a.model]) @> v_trigrams
           AND (a.name ILIKE v_pattern OR a.tag ILIKE v_pattern OR a.serial_number ILIKE v_pattern
                OR a.manufacturer ILIKE v_pattern OR a.model ILIKE v_pattern)
         LIMIT p_limit + 1) s;
    WHEN 'asset_code' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT a.id FROM public.asset a
         WHERE a.lab_organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(a.lab_organization_id, ARRAY[a.name, a.tag, a.serial_number, a.manufacturer, a.model]) @> v_trigrams
           AND (a.tag ILIKE v_pattern OR a.serial_number ILIKE v_pattern OR a.name ILIKE v_pattern)
         LIMIT p_limit + 1) s;
    WHEN 'asset_intake' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT a.id FROM public.asset a
         WHERE a.lab_organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(a.lab_organization_id, ARRAY[a.name, a.tag, a.serial_number, a.manufacturer, a.model]) @> v_trigrams
           AND (a.name ILIKE v_pattern OR a.tag ILIKE v_pattern OR a.serial_number ILIKE v_pattern
                OR a.manufacturer ILIKE v_pattern OR a.model ILIKE v_pattern)
        UNION
        SELECT a.id FROM public.asset a
          JOIN public.customer c ON c.id = a.customer_id AND c.lab_organization_id IS NOT DISTINCT FROM p_org
         WHERE a.lab_organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(c.lab_organization_id, ARRAY[immutable_unaccent(c.name), immutable_unaccent(c.trade_name), immutable_unaccent(c.email)]) @> v_name_trigrams
           AND c.name ILIKE v_pattern
         LIMIT p_limit + 1) s;
    WHEN 'customer' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT c.id FROM public.customer c
         WHERE c.lab_organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(c.lab_organization_id, ARRAY[immutable_unaccent(c.name), immutable_unaccent(c.trade_name), immutable_unaccent(c.email)]) @> v_name_trigrams
           AND (lower(immutable_unaccent(c.name)) LIKE lower(immutable_unaccent(v_pattern))
                OR lower(immutable_unaccent(c.trade_name)) LIKE lower(immutable_unaccent(v_pattern))
                OR c.email ILIKE v_pattern)
        UNION
        SELECT p.customer_id FROM public.party_identifier p
         WHERE p.organization_id = p_org AND p.owner_kind = 'customer' AND p.customer_id IS NOT NULL
           AND (p.display ILIKE v_pattern OR p.value ILIKE v_pattern
                OR (length(v_identifier) >= 3 AND p.value LIKE '%' || v_identifier || '%'))
         LIMIT p_limit + 1) s;
    WHEN 'service_order' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT o.id FROM public.service_order o
         WHERE o.organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(o.organization_id, ARRAY[o.service_order_number]) @> v_trigrams
           AND o.service_order_number ILIKE v_pattern
        UNION
        SELECT o.id FROM public.service_order o
          JOIN public.customer c ON c.id = o.customer_id AND c.lab_organization_id IS NOT DISTINCT FROM p_org
         WHERE o.organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(c.lab_organization_id, ARRAY[immutable_unaccent(c.name), immutable_unaccent(c.trade_name), immutable_unaccent(c.email)]) @> v_name_trigrams
           AND c.name ILIKE v_pattern
        UNION
        SELECT o.id FROM public.service_order o
          JOIN public.asset a ON a.id = o.asset_id AND a.lab_organization_id IS NOT DISTINCT FROM p_org
         WHERE o.organization_id IS NOT DISTINCT FROM p_org
           AND calibra_org_trigrams(a.lab_organization_id, ARRAY[a.name, a.tag, a.serial_number, a.manufacturer, a.model]) @> v_trigrams
           AND (a.name ILIKE v_pattern OR a.serial_number ILIKE v_pattern)
         LIMIT p_limit + 1) s;
  END CASE;
  IF cardinality(v_ids) > p_limit THEN
    RETURN NULL;
  END IF;
  RETURN coalesce(v_ids, '{}');
END
$$;
REVOKE ALL ON FUNCTION calibra_search_candidates(text, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION calibra_search_candidates(text, text, text, integer) TO calibra_app;
CREATE INDEX IF NOT EXISTS calibration_job_search_trigram_idx ON calibration_job
  USING gin (calibra_org_trigrams(organization_id, ARRAY[job_id, certificate_name])) WITH (fastupdate = off);
CREATE INDEX IF NOT EXISTS asset_search_trigram_idx ON asset
  USING gin (calibra_org_trigrams(lab_organization_id, ARRAY[name, tag, serial_number, manufacturer, model])) WITH (fastupdate = off);
CREATE INDEX IF NOT EXISTS customer_search_trigram_idx ON customer
  USING gin (calibra_org_trigrams(lab_organization_id, ARRAY[immutable_unaccent(name), immutable_unaccent(trade_name), immutable_unaccent(email)])) WITH (fastupdate = off);
CREATE INDEX IF NOT EXISTS service_order_search_trigram_idx ON service_order
  USING gin (calibra_org_trigrams(organization_id, ARRAY[service_order_number])) WITH (fastupdate = off);
-- END verbatim: search_candidates
-- BEGIN verbatim: audit_hash_chain_functions
CREATE OR REPLACE FUNCTION calibra_audit_chain_columns(p_table text)
RETURNS text[]
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT CASE p_table
    WHEN 'job_audit_log' THEN ARRAY[
      'id', 'organization_id', 'job_id', 'action', 'changes',
      'performed_by', 'performed_at', 'ip_address', 'reason'
    ]
  END
$$;
CREATE OR REPLACE FUNCTION calibra_audit_chain_content(p_table text, p_row jsonb)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(
           jsonb_object_agg(c.k, p_row -> c.k)
             FILTER (WHERE p_row -> c.k IS NOT NULL AND p_row -> c.k <> 'null'::jsonb),
           '{}'::jsonb
         )::text
    FROM unnest(public.calibra_audit_chain_columns(p_table)) AS c(k)
$$;
CREATE OR REPLACE FUNCTION calibra_audit_chain_hash(
  p_table text, p_seq bigint, p_prev bytea, p_row jsonb
)
RETURNS bytea
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT sha256(
    coalesce(p_prev, '\x'::bytea)
    || convert_to(
         p_table || E'\n' || p_seq::text || E'\n' || public.calibra_audit_chain_content(p_table, p_row),
         'UTF8')
  )
$$;
CREATE OR REPLACE FUNCTION calibra_audit_chain_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_head_seq bigint;
  v_head_hash bytea;
BEGIN
  IF NEW.organization_id IS NULL THEN
    NEW.chain_seq := NULL;
    NEW.prev_hash := NULL;
    NEW.row_hash := NULL;
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(TG_TABLE_NAME || ':' || NEW.organization_id, 7041));

  EXECUTE format(
    'SELECT t.chain_seq, t.row_hash FROM %I.%I t
      WHERE t.organization_id = $1 AND t.chain_seq IS NOT NULL
      ORDER BY t.chain_seq DESC LIMIT 1',
    TG_TABLE_SCHEMA, TG_TABLE_NAME)
    INTO v_head_seq, v_head_hash
    USING NEW.organization_id;

  NEW.chain_seq := coalesce(v_head_seq, 0) + 1;
  NEW.prev_hash := v_head_hash;
  NEW.row_hash := public.calibra_audit_chain_hash(
    TG_TABLE_NAME, NEW.chain_seq, NEW.prev_hash, to_jsonb(NEW));
  RETURN NEW;
END
$$;
CREATE OR REPLACE FUNCTION calibra_audit_chain_head(p_table text, p_org text)
RETURNS TABLE (out_chain_seq bigint, out_row_hash bytea, out_links bigint)
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF public.calibra_audit_chain_columns(p_table) IS NULL THEN
    RAISE EXCEPTION 'calibra: % is not a chained table', p_table;
  END IF;
  RETURN QUERY EXECUTE format(
    'SELECT t.chain_seq, t.row_hash,
            (SELECT count(*) FROM public.%1$I c WHERE c.organization_id = $1 AND c.chain_seq IS NOT NULL)
       FROM public.%1$I t
      WHERE t.organization_id = $1 AND t.chain_seq IS NOT NULL
      ORDER BY t.chain_seq DESC LIMIT 1', p_table)
    USING p_org;
END
$$;
CREATE OR REPLACE FUNCTION calibra_audit_chain_link_hash(p_table text, p_org text, p_seq bigint)
RETURNS bytea
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_hash bytea;
BEGIN
  IF public.calibra_audit_chain_columns(p_table) IS NULL THEN
    RAISE EXCEPTION 'calibra: % is not a chained table', p_table;
  END IF;
  EXECUTE format(
    'SELECT t.row_hash FROM public.%I t WHERE t.organization_id = $1 AND t.chain_seq = $2', p_table)
    INTO v_hash
    USING p_org, p_seq;
  RETURN v_hash;
END
$$;
DROP FUNCTION IF EXISTS calibra_audit_chain_verify(text, text);
CREATE OR REPLACE FUNCTION calibra_audit_chain_verify(
  p_table text, p_org text, p_after_seq bigint DEFAULT 0, p_after_hash bytea DEFAULT NULL
)
RETURNS TABLE (
  out_row_id integer,
  out_chain_seq bigint,
  out_kind text,
  out_expected bytea,
  out_actual bytea
)
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF public.calibra_audit_chain_columns(p_table) IS NULL THEN
    RAISE EXCEPTION 'calibra: % is not a chained table', p_table;
  END IF;
  RETURN QUERY EXECUTE format(
    'WITH chained AS (
       SELECT t.id AS row_id, t.chain_seq AS seq, t.prev_hash, t.row_hash,
              lag(t.chain_seq, 1, $2) OVER w AS lag_seq,
              lag(t.row_hash, 1, $3) OVER w AS lag_hash,
              public.calibra_audit_chain_hash(%2$L, t.chain_seq, t.prev_hash, to_jsonb(t)) AS recomputed
         FROM public.%1$I t
        WHERE t.organization_id = $1 AND t.chain_seq IS NOT NULL AND ($2 = 0 OR t.chain_seq > $2)
       WINDOW w AS (ORDER BY t.chain_seq)
     ), breaks AS (
       SELECT c.row_id, c.seq,
              CASE
                WHEN c.seq IS DISTINCT FROM c.lag_seq + 1 THEN ''sequence_gap''
                WHEN c.prev_hash IS DISTINCT FROM c.lag_hash THEN ''prev_hash_mismatch''
                WHEN c.row_hash IS DISTINCT FROM c.recomputed THEN ''row_hash_mismatch''
              END AS kind,
              CASE
                WHEN c.seq IS DISTINCT FROM c.lag_seq + 1 THEN NULL
                WHEN c.prev_hash IS DISTINCT FROM c.lag_hash THEN c.lag_hash
                ELSE c.recomputed
              END AS expected,
              CASE
                WHEN c.seq IS DISTINCT FROM c.lag_seq + 1 THEN NULL
                WHEN c.prev_hash IS DISTINCT FROM c.lag_hash THEN c.prev_hash
                ELSE c.row_hash
              END AS actual
         FROM chained c
     )
     SELECT b.row_id, b.seq, b.kind, b.expected, b.actual FROM breaks b WHERE b.kind IS NOT NULL
     UNION ALL
     SELECT min(u.id), NULL::bigint, ''unchained_row'', NULL::bytea, NULL::bytea
       FROM public.%1$I u
      WHERE u.organization_id = $1 AND u.chain_seq IS NULL
     HAVING count(*) > 0
     ORDER BY 2 NULLS LAST
     LIMIT 1', p_table, p_table)
    USING p_org, p_after_seq, p_after_hash;
END
$$;
CREATE OR REPLACE FUNCTION calibra_audit_chain_backfill(
  p_table text, p_org text DEFAULT NULL, p_rebuild boolean DEFAULT false
)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_org record;
  v_row record;
  v_seq bigint;
  v_prev bytea;
  v_hash bytea;
  v_total bigint := 0;
  v_was text := coalesce(current_setting('calibra.allow_audit_rewrite', true), '');
BEGIN
  IF NOT public.calibra_session_is_owner() THEN
    RAISE EXCEPTION 'calibra: the audit chain can be (re)built by the table owner only'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF public.calibra_audit_chain_columns(p_table) IS NULL THEN
    RAISE EXCEPTION 'calibra: % is not a chained table', p_table;
  END IF;

  PERFORM set_config('calibra.allow_audit_rewrite', 'on', true);

  IF p_rebuild THEN
    EXECUTE format(
      'UPDATE public.%I SET chain_seq = NULL, prev_hash = NULL, row_hash = NULL
        WHERE organization_id IS NOT NULL AND ($1 IS NULL OR organization_id = $1)
          AND chain_seq IS NOT NULL', p_table)
      USING p_org;
  END IF;

  FOR v_org IN EXECUTE format(
    'SELECT DISTINCT organization_id AS id FROM public.%I
      WHERE organization_id IS NOT NULL AND chain_seq IS NULL
        AND ($1 IS NULL OR organization_id = $1)
      ORDER BY 1', p_table)
    USING p_org
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(p_table || ':' || v_org.id, 7041));
    v_seq := NULL;
    v_prev := NULL;
    EXECUTE format(
      'SELECT t.chain_seq, t.row_hash FROM public.%I t
        WHERE t.organization_id = $1 AND t.chain_seq IS NOT NULL
        ORDER BY t.chain_seq DESC LIMIT 1', p_table)
      INTO v_seq, v_prev
      USING v_org.id;
    v_seq := coalesce(v_seq, 0);

    FOR v_row IN EXECUTE format(
      'SELECT t.id, to_jsonb(t) AS j FROM public.%I t
        WHERE t.organization_id = $1 AND t.chain_seq IS NULL
        ORDER BY t.id', p_table)
      USING v_org.id
    LOOP
      v_seq := v_seq + 1;
      v_hash := public.calibra_audit_chain_hash(p_table, v_seq, v_prev, v_row.j);
      EXECUTE format(
        'UPDATE public.%I SET chain_seq = $1, prev_hash = $2, row_hash = $3 WHERE id = $4', p_table)
        USING v_seq, v_prev, v_hash, v_row.id;
      v_prev := v_hash;
      v_total := v_total + 1;
    END LOOP;
  END LOOP;

  PERFORM set_config('calibra.allow_audit_rewrite', v_was, true);
  RETURN v_total;
END
$$;
-- END verbatim: audit_hash_chain_functions
CREATE UNIQUE INDEX IF NOT EXISTS job_audit_log_org_chain_seq_uidx
  ON public.job_audit_log USING btree (organization_id, chain_seq);
DROP TRIGGER IF EXISTS job_audit_log_hash_chain ON public.job_audit_log;
CREATE TRIGGER job_audit_log_hash_chain
  BEFORE INSERT ON public.job_audit_log
  FOR EACH ROW EXECUTE FUNCTION calibra_audit_chain_before_insert();


DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issued_certificate_status_event_event_check') THEN
    ALTER TABLE "issued_certificate_status_event"
      ADD CONSTRAINT "issued_certificate_status_event_event_check"
      CHECK ("event" IN ('ISSUED', 'SUPERSEDED', 'WITHDRAWN', 'REINSTATED'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issued_certificate_status_event_reason_check') THEN
    ALTER TABLE "issued_certificate_status_event"
      ADD CONSTRAINT "issued_certificate_status_event_reason_check"
      CHECK ("event" NOT IN ('WITHDRAWN', 'REINSTATED') OR length(btrim(coalesce("reason", ''))) > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issued_certificate_status_event_superseded_by_check') THEN
    ALTER TABLE "issued_certificate_status_event"
      ADD CONSTRAINT "issued_certificate_status_event_superseded_by_check"
      CHECK ("event" <> 'SUPERSEDED' OR "superseded_by_job_id" IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issued_certificate_status_event_source_check') THEN
    ALTER TABLE "issued_certificate_status_event"
      ADD CONSTRAINT "issued_certificate_status_event_source_check"
      CHECK ("source" IN ('api', 'worker', 'migration'));
  END IF;
END
$$;
DROP TRIGGER IF EXISTS issued_certificate_status_event_append_only ON public.issued_certificate_status_event;
CREATE TRIGGER issued_certificate_status_event_append_only
  BEFORE UPDATE OR DELETE ON public.issued_certificate_status_event
  FOR EACH ROW EXECUTE FUNCTION calibra_append_only();

DROP TRIGGER IF EXISTS reference_standard_calibration_append_only ON public.reference_standard_calibration;
CREATE TRIGGER reference_standard_calibration_append_only
  BEFORE UPDATE OR DELETE ON public.reference_standard_calibration
  FOR EACH ROW EXECUTE FUNCTION calibra_append_only();
DROP TRIGGER IF EXISTS record_comment_append_only ON public.record_comment;
CREATE TRIGGER record_comment_append_only
  BEFORE UPDATE OR DELETE ON public.record_comment
  FOR EACH ROW EXECUTE FUNCTION calibra_append_only();
ALTER TABLE reference_standard_calibration DROP CONSTRAINT IF EXISTS reference_standard_calibration_interval_check;
ALTER TABLE reference_standard_calibration
  ADD CONSTRAINT reference_standard_calibration_interval_check
  CHECK (next_calibration_date >= calibration_date);
ALTER TABLE reference_standard_calibration DROP CONSTRAINT IF EXISTS reference_standard_calibration_source_check;
ALTER TABLE reference_standard_calibration
  ADD CONSTRAINT reference_standard_calibration_source_check
  CHECK (source IN ('create', 'renew', 'backfill'));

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

-- BEGIN generated: calibra_service_order_status_guard
CREATE OR REPLACE FUNCTION calibra_service_order_status_guard()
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
    IF NEW.status IN ('opened', 'awaiting_tech_evaluation', 'warranty_return') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal service order creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A service order is created in opened, awaiting_tech_evaluation, warranty_return.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('opened', 'awaiting_tech_evaluation'),
    ('opened', 'canceled'),
    ('awaiting_tech_evaluation', 'under_evaluation'),
    ('awaiting_tech_evaluation', 'canceled'),
    ('under_evaluation', 'awaiting_calibration'),
    ('under_evaluation', 'awaiting_final_review'),
    ('under_evaluation', 'ready_for_pickup'),
    ('under_evaluation', 'canceled'),
    ('awaiting_quote_approval', 'quote_approved'),
    ('awaiting_quote_approval', 'quote_rejected'),
    ('awaiting_quote_approval', 'canceled'),
    ('quote_approved', 'repair_in_progress'),
    ('quote_approved', 'awaiting_calibration'),
    ('quote_rejected', 'ready_for_pickup'),
    ('quote_rejected', 'canceled'),
    ('repair_in_progress', 'awaiting_calibration'),
    ('repair_in_progress', 'awaiting_final_review'),
    ('awaiting_calibration', 'calibration_in_progress'),
    ('awaiting_calibration', 'awaiting_final_review'),
    ('calibration_in_progress', 'awaiting_final_review'),
    ('awaiting_final_review', 'ready_for_pickup'),
    ('ready_for_pickup', 'delivered'),
    ('delivered', 'closed'),
    ('warranty_return', 'awaiting_tech_evaluation'),
    ('warranty_return', 'under_evaluation'),
    ('warranty_return', 'canceled'),
    ('opened', 'under_evaluation'),
    ('opened', 'awaiting_calibration'),
    ('opened', 'ready_for_pickup'),
    ('awaiting_tech_evaluation', 'awaiting_calibration'),
    ('awaiting_tech_evaluation', 'ready_for_pickup'),
    ('warranty_return', 'awaiting_calibration'),
    ('warranty_return', 'ready_for_pickup'),
    ('opened', 'awaiting_quote_approval'),
    ('awaiting_tech_evaluation', 'awaiting_quote_approval'),
    ('under_evaluation', 'awaiting_quote_approval'),
    ('quote_approved', 'awaiting_quote_approval'),
    ('quote_rejected', 'awaiting_quote_approval'),
    ('ready_for_pickup', 'awaiting_quote_approval'),
    ('delivered', 'awaiting_quote_approval'),
    ('warranty_return', 'awaiting_quote_approval'),
    ('closed', 'delivered'),
    ('closed', 'awaiting_tech_evaluation'),
    ('canceled', 'opened'),
    ('canceled', 'awaiting_tech_evaluation'),
    ('canceled', 'under_evaluation'),
    ('canceled', 'awaiting_quote_approval'),
    ('canceled', 'quote_rejected'),
    ('canceled', 'warranty_return')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal service order transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the service order with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_service_order_status_guard

DROP TRIGGER IF EXISTS service_order_status_transition_guard ON public.service_order;
CREATE TRIGGER service_order_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.service_order
  FOR EACH ROW EXECUTE FUNCTION calibra_service_order_status_guard();

-- BEGIN generated: calibra_service_order_quote_status_guard
CREATE OR REPLACE FUNCTION calibra_service_order_quote_status_guard()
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
    IF NEW.status IN ('draft') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal service order quote creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A service order quote is created in draft.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('draft', 'sent'),
    ('sent', 'approved'),
    ('sent', 'rejected')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal service order quote transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the service order quote with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_service_order_quote_status_guard

DROP TRIGGER IF EXISTS service_order_quote_status_transition_guard ON public.service_order_quote;
CREATE TRIGGER service_order_quote_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.service_order_quote
  FOR EACH ROW EXECUTE FUNCTION calibra_service_order_quote_status_guard();

-- BEGIN generated: calibra_calibration_visit_status_guard
CREATE OR REPLACE FUNCTION calibra_calibration_visit_status_guard()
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
    IF NEW.status IN ('PROPOSED', 'CONFIRMED') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal calibration visit creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A calibration visit is created in PROPOSED, CONFIRMED.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PROPOSED', 'CONFIRMED'),
    ('PROPOSED', 'IN_PROGRESS'),
    ('CONFIRMED', 'IN_PROGRESS'),
    ('PROPOSED', 'COMPLETED'),
    ('CONFIRMED', 'COMPLETED'),
    ('IN_PROGRESS', 'COMPLETED'),
    ('PROPOSED', 'CANCELLED'),
    ('CONFIRMED', 'CANCELLED'),
    ('IN_PROGRESS', 'CANCELLED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal calibration visit transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the calibration visit with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_calibration_visit_status_guard

DROP TRIGGER IF EXISTS calibration_visit_status_transition_guard ON public.calibration_visit;
CREATE TRIGGER calibration_visit_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.calibration_visit
  FOR EACH ROW EXECUTE FUNCTION calibra_calibration_visit_status_guard();

-- BEGIN generated: calibra_visit_reschedule_request_status_guard
CREATE OR REPLACE FUNCTION calibra_visit_reschedule_request_status_guard()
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
    IF NEW.status IN ('PENDING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal visit reschedule request creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A visit reschedule request is created in PENDING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PENDING', 'ACCEPTED'),
    ('PENDING', 'DECLINED'),
    ('PENDING', 'SUPERSEDED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal visit reschedule request transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the visit reschedule request with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_visit_reschedule_request_status_guard

DROP TRIGGER IF EXISTS visit_reschedule_request_status_transition_guard ON public.visit_reschedule_request;
CREATE TRIGGER visit_reschedule_request_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.visit_reschedule_request
  FOR EACH ROW EXECUTE FUNCTION calibra_visit_reschedule_request_status_guard();

-- BEGIN generated: calibra_calibration_request_status_guard
CREATE OR REPLACE FUNCTION calibra_calibration_request_status_guard()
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
    IF NEW.status IN ('PENDING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal calibration request creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A calibration request is created in PENDING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PENDING', 'UNDER_REVIEW'),
    ('PENDING', 'APPROVED'),
    ('UNDER_REVIEW', 'APPROVED'),
    ('PENDING', 'REJECTED'),
    ('UNDER_REVIEW', 'REJECTED'),
    ('APPROVED', 'REJECTED'),
    ('APPROVED', 'CONVERTED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal calibration request transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the calibration request with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_calibration_request_status_guard

DROP TRIGGER IF EXISTS calibration_request_status_transition_guard ON public.calibration_request;
CREATE TRIGGER calibration_request_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.calibration_request
  FOR EACH ROW EXECUTE FUNCTION calibra_calibration_request_status_guard();

-- BEGIN generated: calibra_calibration_method_status_guard
CREATE OR REPLACE FUNCTION calibra_calibration_method_status_guard()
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
    IF NEW.status IN ('DRAFT') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal calibration method creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A calibration method is created in DRAFT.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DRAFT', 'PENDING_APPROVAL'),
    ('PENDING_APPROVAL', 'TECHNICAL_REVIEWED'),
    ('TECHNICAL_REVIEWED', 'PUBLISHED'),
    ('PUBLISHED', 'ARCHIVED'),
    ('PENDING_APPROVAL', 'DRAFT'),
    ('TECHNICAL_REVIEWED', 'DRAFT')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal calibration method transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the calibration method with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_calibration_method_status_guard

DROP TRIGGER IF EXISTS calibration_method_status_transition_guard ON public.calibration_method;
CREATE TRIGGER calibration_method_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.calibration_method
  FOR EACH ROW EXECUTE FUNCTION calibra_calibration_method_status_guard();

-- BEGIN generated: calibra_method_monte_carlo_run_status_guard
CREATE OR REPLACE FUNCTION calibra_method_monte_carlo_run_status_guard()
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
    RAISE EXCEPTION 'calibra: illegal Monte Carlo validation run creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A Monte Carlo validation run is created in QUEUED.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('QUEUED', 'RUNNING'),
    ('RUNNING', 'COMPLETED'),
    ('QUEUED', 'FAILED'),
    ('RUNNING', 'FAILED'),
    ('QUEUED', 'CANCELLED'),
    ('RUNNING', 'CANCELLED'),
    ('RUNNING', 'TIMED_OUT')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal Monte Carlo validation run transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the Monte Carlo validation run with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_method_monte_carlo_run_status_guard

DROP TRIGGER IF EXISTS method_monte_carlo_run_status_transition_guard ON public.method_monte_carlo_run;
CREATE TRIGGER method_monte_carlo_run_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.method_monte_carlo_run
  FOR EACH ROW EXECUTE FUNCTION calibra_method_monte_carlo_run_status_guard();

-- BEGIN generated: calibra_asset_status_guard
CREATE OR REPLACE FUNCTION calibra_asset_status_guard()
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
    IF NEW.status IN ('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'SCRAPPED') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal asset creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A asset is created in ACTIVE, INACTIVE, MAINTENANCE, SCRAPPED.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('ACTIVE', 'INACTIVE'),
    ('ACTIVE', 'MAINTENANCE'),
    ('ACTIVE', 'SCRAPPED'),
    ('INACTIVE', 'ACTIVE'),
    ('INACTIVE', 'MAINTENANCE'),
    ('INACTIVE', 'SCRAPPED'),
    ('MAINTENANCE', 'ACTIVE'),
    ('MAINTENANCE', 'INACTIVE'),
    ('MAINTENANCE', 'SCRAPPED'),
    ('SCRAPPED', 'ACTIVE'),
    ('SCRAPPED', 'INACTIVE'),
    ('SCRAPPED', 'MAINTENANCE')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal asset transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the asset with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_asset_status_guard

DROP TRIGGER IF EXISTS asset_status_transition_guard ON public.asset;
CREATE TRIGGER asset_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.asset
  FOR EACH ROW EXECUTE FUNCTION calibra_asset_status_guard();

-- BEGIN generated: calibra_reference_standard_status_guard
CREATE OR REPLACE FUNCTION calibra_reference_standard_status_guard()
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
    IF NEW.status IN ('ACTIVE', 'INACTIVE', 'OUT_OF_TOLERANCE', 'SENT_FOR_CALIBRATION') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal reference standard creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A reference standard is created in ACTIVE, INACTIVE, OUT_OF_TOLERANCE, SENT_FOR_CALIBRATION.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('ACTIVE', 'INACTIVE'),
    ('ACTIVE', 'OUT_OF_TOLERANCE'),
    ('ACTIVE', 'SENT_FOR_CALIBRATION'),
    ('INACTIVE', 'ACTIVE'),
    ('INACTIVE', 'OUT_OF_TOLERANCE'),
    ('INACTIVE', 'SENT_FOR_CALIBRATION'),
    ('OUT_OF_TOLERANCE', 'INACTIVE'),
    ('OUT_OF_TOLERANCE', 'SENT_FOR_CALIBRATION'),
    ('SENT_FOR_CALIBRATION', 'INACTIVE'),
    ('SENT_FOR_CALIBRATION', 'OUT_OF_TOLERANCE'),
    ('OUT_OF_TOLERANCE', 'ACTIVE'),
    ('SENT_FOR_CALIBRATION', 'ACTIVE')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal reference standard transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the reference standard with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_reference_standard_status_guard

DROP TRIGGER IF EXISTS reference_standard_status_transition_guard ON public.reference_standard;
CREATE TRIGGER reference_standard_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.reference_standard
  FOR EACH ROW EXECUTE FUNCTION calibra_reference_standard_status_guard();

-- BEGIN generated: calibra_mass_composition_profile_status_guard
CREATE OR REPLACE FUNCTION calibra_mass_composition_profile_status_guard()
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
    IF NEW.status IN ('ACTIVE') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal mass composition profile creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A mass composition profile is created in ACTIVE.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('INACTIVE', 'ACTIVE'),
    ('ACTIVE', 'INACTIVE')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal mass composition profile transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the mass composition profile with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_mass_composition_profile_status_guard

DROP TRIGGER IF EXISTS mass_composition_profile_status_transition_guard ON public.mass_composition_profile;
CREATE TRIGGER mass_composition_profile_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.mass_composition_profile
  FOR EACH ROW EXECUTE FUNCTION calibra_mass_composition_profile_status_guard();

-- BEGIN generated: calibra_corrective_action_status_guard
CREATE OR REPLACE FUNCTION calibra_corrective_action_status_guard()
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
    IF NEW.status IN ('OPEN') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal corrective action creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A corrective action is created in OPEN.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('OPEN', 'INVESTIGATION'),
    ('OPEN', 'IMPLEMENTATION'),
    ('INVESTIGATION', 'IMPLEMENTATION'),
    ('IMPLEMENTATION', 'VERIFICATION'),
    ('VERIFICATION', 'CLOSED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal corrective action transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the corrective action with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_corrective_action_status_guard

DROP TRIGGER IF EXISTS corrective_action_status_transition_guard ON public.corrective_action;
CREATE TRIGGER corrective_action_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.corrective_action
  FOR EACH ROW EXECUTE FUNCTION calibra_corrective_action_status_guard();

-- BEGIN generated: calibra_non_conformance_status_guard
CREATE OR REPLACE FUNCTION calibra_non_conformance_status_guard()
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
    IF NEW.status IN ('open') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal nonconformance creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A nonconformance is created in open.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('open', 'under_review'),
    ('open', 'resolved'),
    ('under_review', 'resolved')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal nonconformance transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the nonconformance with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_non_conformance_status_guard

DROP TRIGGER IF EXISTS non_conformance_status_transition_guard ON public.non_conformance;
CREATE TRIGGER non_conformance_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.non_conformance
  FOR EACH ROW EXECUTE FUNCTION calibra_non_conformance_status_guard();

-- BEGIN generated: calibra_standard_recall_status_guard
CREATE OR REPLACE FUNCTION calibra_standard_recall_status_guard()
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
    IF NEW.status IN ('DRAFT') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal standard recall creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A standard recall is created in DRAFT.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DRAFT', 'SENT')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal standard recall transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the standard recall with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_standard_recall_status_guard

DROP TRIGGER IF EXISTS standard_recall_status_transition_guard ON public.standard_recall;
CREATE TRIGGER standard_recall_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.standard_recall
  FOR EACH ROW EXECUTE FUNCTION calibra_standard_recall_status_guard();

-- BEGIN generated: calibra_oot_notification_status_guard
CREATE OR REPLACE FUNCTION calibra_oot_notification_status_guard()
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
    IF NEW.status IN ('PENDING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal out-of-tolerance notification creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A out-of-tolerance notification is created in PENDING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PENDING', 'GENERATED'),
    ('GENERATED', 'SENT'),
    ('PENDING', 'ACKNOWLEDGED'),
    ('GENERATED', 'ACKNOWLEDGED'),
    ('SENT', 'ACKNOWLEDGED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal out-of-tolerance notification transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the out-of-tolerance notification with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_oot_notification_status_guard

DROP TRIGGER IF EXISTS oot_notification_status_transition_guard ON public.oot_notification;
CREATE TRIGGER oot_notification_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.oot_notification
  FOR EACH ROW EXECUTE FUNCTION calibra_oot_notification_status_guard();

-- BEGIN generated: calibra_asset_oot_event_status_guard
CREATE OR REPLACE FUNCTION calibra_asset_oot_event_status_guard()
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
    IF NEW.status IN ('OPEN') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal asset out-of-tolerance event creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A asset out-of-tolerance event is created in OPEN.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('OPEN', 'ASSESSED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal asset out-of-tolerance event transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the asset out-of-tolerance event with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_asset_oot_event_status_guard

DROP TRIGGER IF EXISTS asset_oot_event_status_transition_guard ON public.asset_oot_event;
CREATE TRIGGER asset_oot_event_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.asset_oot_event
  FOR EACH ROW EXECUTE FUNCTION calibra_asset_oot_event_status_guard();

-- BEGIN generated: calibra_personnel_competence_status_guard
CREATE OR REPLACE FUNCTION calibra_personnel_competence_status_guard()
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
    IF NEW.status IN ('REQUESTED') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal personnel competence creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A personnel competence is created in REQUESTED.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('REQUESTED', 'TRAINING_ASSIGNED'),
    ('PENDING_EVALUATION', 'TRAINING_ASSIGNED'),
    ('TRAINING_ASSIGNED', 'IN_TRAINING'),
    ('IN_TRAINING', 'PENDING_EVALUATION'),
    ('PENDING_EVALUATION', 'ACTIVE'),
    ('REQUESTED', 'CANCELLED'),
    ('TRAINING_ASSIGNED', 'CANCELLED'),
    ('IN_TRAINING', 'CANCELLED'),
    ('PENDING_EVALUATION', 'CANCELLED'),
    ('ACTIVE', 'SUSPENDED'),
    ('EXPIRED', 'ACTIVE'),
    ('SUSPENDED', 'ACTIVE'),
    ('ACTIVE', 'EXPIRED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal personnel competence transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the personnel competence with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_personnel_competence_status_guard

DROP TRIGGER IF EXISTS personnel_competence_status_transition_guard ON public.personnel_competence;
CREATE TRIGGER personnel_competence_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.personnel_competence
  FOR EACH ROW EXECUTE FUNCTION calibra_personnel_competence_status_guard();

-- BEGIN generated: calibra_training_record_status_guard
CREATE OR REPLACE FUNCTION calibra_training_record_status_guard()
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
    IF NEW.status IN ('planned') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal training record creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A training record is created in planned.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('planned', 'in_progress'),
    ('planned', 'completed'),
    ('planned', 'failed'),
    ('in_progress', 'planned'),
    ('in_progress', 'completed'),
    ('in_progress', 'failed'),
    ('completed', 'planned'),
    ('completed', 'in_progress'),
    ('completed', 'failed'),
    ('failed', 'planned'),
    ('failed', 'in_progress'),
    ('failed', 'completed')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal training record transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the training record with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_training_record_status_guard

DROP TRIGGER IF EXISTS training_record_status_transition_guard ON public.training_record;
CREATE TRIGGER training_record_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.training_record
  FOR EACH ROW EXECUTE FUNCTION calibra_training_record_status_guard();

-- BEGIN generated: calibra_authorized_signatory_status_guard
CREATE OR REPLACE FUNCTION calibra_authorized_signatory_status_guard()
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
    IF NEW.status IN ('ACTIVE') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal authorized signatory creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A authorized signatory is created in ACTIVE.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('ACTIVE', 'REVOKED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal authorized signatory transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the authorized signatory with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_authorized_signatory_status_guard

DROP TRIGGER IF EXISTS authorized_signatory_status_transition_guard ON public.authorized_signatory;
CREATE TRIGGER authorized_signatory_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.authorized_signatory
  FOR EACH ROW EXECUTE FUNCTION calibra_authorized_signatory_status_guard();

-- BEGIN generated: calibra_proficiency_test_overall_status_guard
CREATE OR REPLACE FUNCTION calibra_proficiency_test_overall_status_guard()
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
    IF NEW.overall_status IN ('pending') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal proficiency test creation overall_status %', NEW.overall_status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'overall_status',
            HINT = 'A proficiency test is created in pending.';
  END IF;

  IF NEW.overall_status IS NOT DISTINCT FROM OLD.overall_status THEN
    RETURN NEW;
  END IF;

  IF (OLD.overall_status, NEW.overall_status) IN (
    ('pending', 'satisfactory'),
    ('pending', 'questionable'),
    ('pending', 'unsatisfactory'),
    ('satisfactory', 'questionable'),
    ('satisfactory', 'unsatisfactory'),
    ('questionable', 'satisfactory'),
    ('questionable', 'unsatisfactory'),
    ('unsatisfactory', 'satisfactory'),
    ('unsatisfactory', 'questionable')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal proficiency test transition % -> %', OLD.overall_status, NEW.overall_status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'overall_status',
          HINT = 'Move the proficiency test with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_proficiency_test_overall_status_guard

DROP TRIGGER IF EXISTS proficiency_test_overall_status_transition_guard ON public.proficiency_test;
CREATE TRIGGER proficiency_test_overall_status_transition_guard
  BEFORE INSERT OR UPDATE OF overall_status ON public.proficiency_test
  FOR EACH ROW EXECUTE FUNCTION calibra_proficiency_test_overall_status_guard();

-- BEGIN generated: calibra_control_chart_status_guard
CREATE OR REPLACE FUNCTION calibra_control_chart_status_guard()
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
    IF NEW.status IN ('insufficient_data') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal control chart creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A control chart is created in insufficient_data.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('insufficient_data', 'in_control'),
    ('insufficient_data', 'trending'),
    ('insufficient_data', 'out_of_control'),
    ('in_control', 'insufficient_data'),
    ('in_control', 'trending'),
    ('in_control', 'out_of_control'),
    ('trending', 'insufficient_data'),
    ('trending', 'in_control'),
    ('trending', 'out_of_control'),
    ('out_of_control', 'insufficient_data'),
    ('out_of_control', 'in_control'),
    ('out_of_control', 'trending')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal control chart transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the control chart with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_control_chart_status_guard

DROP TRIGGER IF EXISTS control_chart_status_transition_guard ON public.control_chart;
CREATE TRIGGER control_chart_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.control_chart
  FOR EACH ROW EXECUTE FUNCTION calibra_control_chart_status_guard();

-- BEGIN generated: calibra_certificate_release_status_guard
CREATE OR REPLACE FUNCTION calibra_certificate_release_status_guard()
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
    IF NEW.status IN ('HELD_FOR_BILLING', 'HELD_FOR_PAYMENT', 'RELEASED', 'RELEASED_BY_EXCEPTION') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal certificate release creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A certificate release is created in HELD_FOR_BILLING, HELD_FOR_PAYMENT, RELEASED, RELEASED_BY_EXCEPTION.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('HELD_FOR_BILLING', 'HELD_FOR_PAYMENT'),
    ('HELD_FOR_BILLING', 'RELEASED'),
    ('HELD_FOR_PAYMENT', 'HELD_FOR_BILLING'),
    ('HELD_FOR_PAYMENT', 'RELEASED'),
    ('RELEASED', 'HELD_FOR_BILLING'),
    ('RELEASED', 'HELD_FOR_PAYMENT'),
    ('HELD_FOR_BILLING', 'RELEASED_BY_EXCEPTION'),
    ('HELD_FOR_PAYMENT', 'RELEASED_BY_EXCEPTION'),
    ('RELEASED', 'RELEASED_BY_EXCEPTION')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal certificate release transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the certificate release with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_certificate_release_status_guard

DROP TRIGGER IF EXISTS certificate_release_status_transition_guard ON public.certificate_release;
CREATE TRIGGER certificate_release_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.certificate_release
  FOR EACH ROW EXECUTE FUNCTION calibra_certificate_release_status_guard();

-- BEGIN generated: calibra_commercial_agreement_status_guard
CREATE OR REPLACE FUNCTION calibra_commercial_agreement_status_guard()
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
    IF NEW.status IN ('DRAFT') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal commercial agreement creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A commercial agreement is created in DRAFT.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DRAFT', 'ACTIVE'),
    ('DRAFT', 'EXPIRED'),
    ('DRAFT', 'CANCELED'),
    ('ACTIVE', 'DRAFT'),
    ('ACTIVE', 'EXPIRED'),
    ('ACTIVE', 'CANCELED'),
    ('EXPIRED', 'DRAFT'),
    ('EXPIRED', 'ACTIVE'),
    ('EXPIRED', 'CANCELED'),
    ('CANCELED', 'DRAFT'),
    ('CANCELED', 'ACTIVE'),
    ('CANCELED', 'EXPIRED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal commercial agreement transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the commercial agreement with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_commercial_agreement_status_guard

DROP TRIGGER IF EXISTS commercial_agreement_status_transition_guard ON public.commercial_agreement;
CREATE TRIGGER commercial_agreement_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.commercial_agreement
  FOR EACH ROW EXECUTE FUNCTION calibra_commercial_agreement_status_guard();

-- BEGIN generated: calibra_billing_document_status_guard
CREATE OR REPLACE FUNCTION calibra_billing_document_status_guard()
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
    IF NEW.status IN ('DRAFT', 'ISSUED') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal billing document creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A billing document is created in DRAFT, ISSUED.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DRAFT', 'ISSUED'),
    ('ISSUED', 'PAID'),
    ('OVERDUE', 'PAID'),
    ('DRAFT', 'VOID'),
    ('ISSUED', 'VOID'),
    ('PAID', 'VOID'),
    ('OVERDUE', 'VOID'),
    ('ISSUED', 'OVERDUE'),
    ('PAID', 'ISSUED'),
    ('PAID', 'OVERDUE'),
    ('OVERDUE', 'ISSUED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal billing document transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the billing document with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_billing_document_status_guard

DROP TRIGGER IF EXISTS billing_document_status_transition_guard ON public.billing_document;
CREATE TRIGGER billing_document_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.billing_document
  FOR EACH ROW EXECUTE FUNCTION calibra_billing_document_status_guard();

-- BEGIN generated: calibra_billing_document_export_status_guard
CREATE OR REPLACE FUNCTION calibra_billing_document_export_status_guard()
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
    IF NEW.export_status IN ('NOT_EXPORTED') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal billing document export creation export_status %', NEW.export_status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'export_status',
            HINT = 'A billing document export is created in NOT_EXPORTED.';
  END IF;

  IF NEW.export_status IS NOT DISTINCT FROM OLD.export_status THEN
    RETURN NEW;
  END IF;

  IF (OLD.export_status, NEW.export_status) IN (
    ('NOT_EXPORTED', 'EXPORTED'),
    ('FAILED', 'EXPORTED'),
    ('NOT_EXPORTED', 'FAILED'),
    ('EXPORTED', 'FAILED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal billing document export transition % -> %', OLD.export_status, NEW.export_status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'export_status',
          HINT = 'Move the billing document export with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_billing_document_export_status_guard

DROP TRIGGER IF EXISTS billing_document_export_status_transition_guard ON public.billing_document;
CREATE TRIGGER billing_document_export_status_transition_guard
  BEFORE INSERT OR UPDATE OF export_status ON public.billing_document
  FOR EACH ROW EXECUTE FUNCTION calibra_billing_document_export_status_guard();

-- BEGIN generated: calibra_receivable_installment_status_guard
CREATE OR REPLACE FUNCTION calibra_receivable_installment_status_guard()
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
    IF NEW.status IN ('OPEN') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal receivable installment creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A receivable installment is created in OPEN.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('OPEN', 'PAID'),
    ('OVERDUE', 'PAID'),
    ('OPEN', 'VOID'),
    ('PAID', 'VOID'),
    ('OVERDUE', 'VOID'),
    ('OPEN', 'OVERDUE'),
    ('PAID', 'OPEN'),
    ('PAID', 'OVERDUE'),
    ('OVERDUE', 'OPEN'),
    ('VOID', 'OPEN'),
    ('VOID', 'PAID'),
    ('VOID', 'OVERDUE')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal receivable installment transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the receivable installment with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_receivable_installment_status_guard

DROP TRIGGER IF EXISTS receivable_installment_status_transition_guard ON public.receivable_installment;
CREATE TRIGGER receivable_installment_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.receivable_installment
  FOR EACH ROW EXECUTE FUNCTION calibra_receivable_installment_status_guard();

-- BEGIN generated: calibra_organization_integration_status_guard
CREATE OR REPLACE FUNCTION calibra_organization_integration_status_guard()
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
    IF NEW.status IN ('ACTIVE') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal integration creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A integration is created in ACTIVE.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DISABLED', 'ACTIVE'),
    ('ACTION_REQUIRED', 'ACTIVE'),
    ('ACTIVE', 'ACTION_REQUIRED'),
    ('DISABLED', 'ACTION_REQUIRED'),
    ('ACTIVE', 'DISABLED'),
    ('ACTION_REQUIRED', 'DISABLED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal integration transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the integration with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_organization_integration_status_guard

DROP TRIGGER IF EXISTS organization_integration_status_transition_guard ON public.organization_integration;
CREATE TRIGGER organization_integration_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.organization_integration
  FOR EACH ROW EXECUTE FUNCTION calibra_organization_integration_status_guard();

-- BEGIN generated: calibra_integration_sync_run_status_guard
CREATE OR REPLACE FUNCTION calibra_integration_sync_run_status_guard()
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
    IF NEW.status IN ('PENDING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal integration sync run creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A integration sync run is created in PENDING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PENDING', 'RUNNING'),
    ('RUNNING', 'COMPLETED'),
    ('RUNNING', 'PARTIAL'),
    ('RUNNING', 'FAILED'),
    ('PENDING', 'FAILED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal integration sync run transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the integration sync run with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_integration_sync_run_status_guard

DROP TRIGGER IF EXISTS integration_sync_run_status_transition_guard ON public.integration_sync_run;
CREATE TRIGGER integration_sync_run_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.integration_sync_run
  FOR EACH ROW EXECUTE FUNCTION calibra_integration_sync_run_status_guard();

-- BEGIN generated: calibra_integration_sync_item_status_guard
CREATE OR REPLACE FUNCTION calibra_integration_sync_item_status_guard()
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
    IF NEW.status IN ('RUNNING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal integration sync item creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A integration sync item is created in RUNNING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('RUNNING', 'SUCCEEDED'),
    ('RUNNING', 'FAILED'),
    ('RUNNING', 'DEAD_LETTER')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal integration sync item transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the integration sync item with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_integration_sync_item_status_guard

DROP TRIGGER IF EXISTS integration_sync_item_status_transition_guard ON public.integration_sync_item;
CREATE TRIGGER integration_sync_item_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.integration_sync_item
  FOR EACH ROW EXECUTE FUNCTION calibra_integration_sync_item_status_guard();

-- BEGIN generated: calibra_public_api_webhook_subscription_status_guard
CREATE OR REPLACE FUNCTION calibra_public_api_webhook_subscription_status_guard()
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
    IF NEW.status IN ('ACTIVE', 'INACTIVE') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal webhook subscription creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A webhook subscription is created in ACTIVE, INACTIVE.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('ACTIVE', 'INACTIVE'),
    ('INACTIVE', 'ACTIVE')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal webhook subscription transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the webhook subscription with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_public_api_webhook_subscription_status_guard

DROP TRIGGER IF EXISTS public_api_webhook_subscription_status_transition_guard ON public.public_api_webhook_subscription;
CREATE TRIGGER public_api_webhook_subscription_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.public_api_webhook_subscription
  FOR EACH ROW EXECUTE FUNCTION calibra_public_api_webhook_subscription_status_guard();

-- BEGIN generated: calibra_public_api_webhook_delivery_status_guard
CREATE OR REPLACE FUNCTION calibra_public_api_webhook_delivery_status_guard()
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
    IF NEW.status IN ('PENDING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal webhook delivery creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A webhook delivery is created in PENDING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PENDING', 'SUCCESS'),
    ('PENDING', 'FAILED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal webhook delivery transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the webhook delivery with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_public_api_webhook_delivery_status_guard

DROP TRIGGER IF EXISTS public_api_webhook_delivery_status_transition_guard ON public.public_api_webhook_delivery;
CREATE TRIGGER public_api_webhook_delivery_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.public_api_webhook_delivery
  FOR EACH ROW EXECUTE FUNCTION calibra_public_api_webhook_delivery_status_guard();

-- BEGIN generated: calibra_organization_status_guard
CREATE OR REPLACE FUNCTION calibra_organization_status_guard()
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
    IF NEW.status IN ('ACTIVE') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal organization creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A organization is created in ACTIVE.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('ACTIVE', 'SUSPENDED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal organization transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the organization with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_organization_status_guard

DROP TRIGGER IF EXISTS organization_status_transition_guard ON public.organization;
CREATE TRIGGER organization_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.organization
  FOR EACH ROW EXECUTE FUNCTION calibra_organization_status_guard();

-- BEGIN generated: calibra_organization_unit_status_guard
CREATE OR REPLACE FUNCTION calibra_organization_unit_status_guard()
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
    IF NEW.status IN ('ACTIVE') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal organization unit creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A organization unit is created in ACTIVE.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('ACTIVE', 'ARCHIVED'),
    ('ARCHIVED', 'ACTIVE')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal organization unit transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the organization unit with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_organization_unit_status_guard

DROP TRIGGER IF EXISTS organization_unit_status_transition_guard ON public.organization_unit;
CREATE TRIGGER organization_unit_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.organization_unit
  FOR EACH ROW EXECUTE FUNCTION calibra_organization_unit_status_guard();

-- BEGIN generated: calibra_organization_email_domain_status_guard
CREATE OR REPLACE FUNCTION calibra_organization_email_domain_status_guard()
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
    IF NEW.status IN ('pending', 'verified', 'failed', 'not_started', 'partially_verified', 'partially_failed') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal email domain creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A email domain is created in pending, verified, failed, not_started, partially_verified, partially_failed.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('pending', 'verified'),
    ('pending', 'failed'),
    ('pending', 'not_started'),
    ('pending', 'partially_verified'),
    ('pending', 'partially_failed'),
    ('verified', 'pending'),
    ('verified', 'failed'),
    ('verified', 'not_started'),
    ('verified', 'partially_verified'),
    ('verified', 'partially_failed'),
    ('failed', 'pending'),
    ('failed', 'verified'),
    ('failed', 'not_started'),
    ('failed', 'partially_verified'),
    ('failed', 'partially_failed'),
    ('not_started', 'pending'),
    ('not_started', 'verified'),
    ('not_started', 'failed'),
    ('not_started', 'partially_verified'),
    ('not_started', 'partially_failed'),
    ('partially_verified', 'pending'),
    ('partially_verified', 'verified'),
    ('partially_verified', 'failed'),
    ('partially_verified', 'not_started'),
    ('partially_verified', 'partially_failed'),
    ('partially_failed', 'pending'),
    ('partially_failed', 'verified'),
    ('partially_failed', 'failed'),
    ('partially_failed', 'not_started'),
    ('partially_failed', 'partially_verified')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal email domain transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the email domain with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_organization_email_domain_status_guard

DROP TRIGGER IF EXISTS organization_email_domain_status_transition_guard ON public.organization_email_domain;
CREATE TRIGGER organization_email_domain_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.organization_email_domain
  FOR EACH ROW EXECUTE FUNCTION calibra_organization_email_domain_status_guard();

-- BEGIN generated: calibra_organization_email_domain_key_status_guard
CREATE OR REPLACE FUNCTION calibra_organization_email_domain_key_status_guard()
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
    IF NEW.key_status IN ('ok') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal email domain key creation key_status %', NEW.key_status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'key_status',
            HINT = 'A email domain key is created in ok.';
  END IF;

  IF NEW.key_status IS NOT DISTINCT FROM OLD.key_status THEN
    RETURN NEW;
  END IF;

  IF (OLD.key_status, NEW.key_status) IN (
    ('ok', 'invalid'),
    ('ok', 'rate_limited'),
    ('rate_limited', 'invalid'),
    ('invalid', 'rate_limited'),
    ('invalid', 'ok'),
    ('rate_limited', 'ok')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal email domain key transition % -> %', OLD.key_status, NEW.key_status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'key_status',
          HINT = 'Move the email domain key with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_organization_email_domain_key_status_guard

DROP TRIGGER IF EXISTS organization_email_domain_key_status_transition_guard ON public.organization_email_domain;
CREATE TRIGGER organization_email_domain_key_status_transition_guard
  BEFORE INSERT OR UPDATE OF key_status ON public.organization_email_domain
  FOR EACH ROW EXECUTE FUNCTION calibra_organization_email_domain_key_status_guard();

-- BEGIN generated: calibra_notification_status_guard
CREATE OR REPLACE FUNCTION calibra_notification_status_guard()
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
    IF NEW.status IN ('UNREAD') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal notification creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A notification is created in UNREAD.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('UNREAD', 'READ'),
    ('UNREAD', 'ARCHIVED'),
    ('READ', 'ARCHIVED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal notification transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the notification with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_notification_status_guard

DROP TRIGGER IF EXISTS notification_status_transition_guard ON public.notification;
CREATE TRIGGER notification_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.notification
  FOR EACH ROW EXECUTE FUNCTION calibra_notification_status_guard();

-- BEGIN generated: calibra_app_queue_job_status_guard
CREATE OR REPLACE FUNCTION calibra_app_queue_job_status_guard()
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
    IF NEW.status IN ('PENDING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal queue job creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A queue job is created in PENDING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PENDING', 'PROCESSING'),
    ('PROCESSING', 'COMPLETED'),
    ('PROCESSING', 'PENDING'),
    ('PROCESSING', 'FAILED'),
    ('PENDING', 'COMPLETED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal queue job transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the queue job with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_app_queue_job_status_guard

DROP TRIGGER IF EXISTS app_queue_job_status_transition_guard ON public.app_queue_job;
CREATE TRIGGER app_queue_job_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.app_queue_job
  FOR EACH ROW EXECUTE FUNCTION calibra_app_queue_job_status_guard();

-- BEGIN generated: calibra_queue_job_receipt_status_guard
CREATE OR REPLACE FUNCTION calibra_queue_job_receipt_status_guard()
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
    IF NEW.status IN ('RUNNING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal queue job receipt creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A queue job receipt is created in RUNNING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('RUNNING', 'COMPLETED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal queue job receipt transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the queue job receipt with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_queue_job_receipt_status_guard

DROP TRIGGER IF EXISTS queue_job_receipt_status_transition_guard ON public.queue_job_receipt;
CREATE TRIGGER queue_job_receipt_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.queue_job_receipt
  FOR EACH ROW EXECUTE FUNCTION calibra_queue_job_receipt_status_guard();

-- BEGIN generated: calibra_portal_export_job_status_guard
CREATE OR REPLACE FUNCTION calibra_portal_export_job_status_guard()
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
    IF NEW.status IN ('PENDING') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal portal export job creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A portal export job is created in PENDING.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('PENDING', 'PROCESSING'),
    ('PROCESSING', 'COMPLETED'),
    ('PENDING', 'FAILED'),
    ('PROCESSING', 'FAILED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal portal export job transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the portal export job with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_portal_export_job_status_guard

DROP TRIGGER IF EXISTS portal_export_job_status_transition_guard ON public.portal_export_job;
CREATE TRIGGER portal_export_job_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.portal_export_job
  FOR EACH ROW EXECUTE FUNCTION calibra_portal_export_job_status_guard();

-- BEGIN generated: calibra_cron_run_last_status_guard
CREATE OR REPLACE FUNCTION calibra_cron_run_last_status_guard()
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
    IF NEW.last_status IS NULL OR NEW.last_status IN ('ok', 'error') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal cron run creation last_status %', NEW.last_status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'last_status',
            HINT = 'A cron run is created in ok, error.';
  END IF;

  IF NEW.last_status IS NOT DISTINCT FROM OLD.last_status THEN
    RETURN NEW;
  END IF;

  IF OLD.last_status IS NULL AND NEW.last_status IN ('ok', 'error') THEN
    RETURN NEW;
  END IF;

  IF (OLD.last_status, NEW.last_status) IN (
    ('ok', 'error'),
    ('error', 'ok')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal cron run transition % -> %', OLD.last_status, NEW.last_status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'last_status',
          HINT = 'Move the cron run with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_cron_run_last_status_guard

DROP TRIGGER IF EXISTS cron_run_last_status_transition_guard ON public.cron_run;
CREATE TRIGGER cron_run_last_status_transition_guard
  BEFORE INSERT OR UPDATE OF last_status ON public.cron_run
  FOR EACH ROW EXECUTE FUNCTION calibra_cron_run_last_status_guard();

-- BEGIN generated: calibra_legal_hold_status_guard
CREATE OR REPLACE FUNCTION calibra_legal_hold_status_guard()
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
    IF NEW.status IN ('active') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal legal hold creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A legal hold is created in active.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('active', 'released')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal legal hold transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the legal hold with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_legal_hold_status_guard

DROP TRIGGER IF EXISTS legal_hold_status_transition_guard ON public.legal_hold;
CREATE TRIGGER legal_hold_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.legal_hold
  FOR EACH ROW EXECUTE FUNCTION calibra_legal_hold_status_guard();

-- BEGIN generated: calibra_data_subject_request_status_guard
CREATE OR REPLACE FUNCTION calibra_data_subject_request_status_guard()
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
    IF NEW.status IN ('received') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal data subject request creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A data subject request is created in received.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('received', 'completed'),
    ('received', 'rejected')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal data subject request transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the data subject request with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_data_subject_request_status_guard

DROP TRIGGER IF EXISTS data_subject_request_status_transition_guard ON public.data_subject_request;
CREATE TRIGGER data_subject_request_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.data_subject_request
  FOR EACH ROW EXECUTE FUNCTION calibra_data_subject_request_status_guard();

ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_instrument_known;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_instrument_known CHECK (instrument IN ('credit_note', 'credit_statement'));
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_scope_known;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_scope_known CHECK (scope IN ('full', 'partial'));
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_reason_code_known;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_reason_code_known CHECK (reason_code IN ('price_correction', 'service_not_performed', 'duplicate_billing', 'service_canceled', 'commercial_concession', 'other'));
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_reason_present;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_reason_present CHECK (length(btrim(reason)) >= 3);
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_series_shape;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_series_shape CHECK (series ~ '^[A-Z]{1,4}$');
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_number_when_issued;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_number_when_issued CHECK (
    (status = 'DRAFT' AND credit_note_number IS NULL AND issue_date IS NULL)
    OR status = 'VOID'
    OR (status = 'ISSUED' AND credit_note_number IS NOT NULL AND issue_date IS NOT NULL)
  );
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_void_reason_present;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_void_reason_present CHECK (status <> 'VOID' OR length(btrim(coalesce(void_reason, ''))) >= 3);
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_amounts_nonnegative;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_amounts_nonnegative CHECK (
    subtotal_cents >= 0 AND discount_cents >= 0 AND tax_cents >= 0 AND total_cents >= 0
  );
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_tax_treatment_known;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_tax_treatment_known CHECK (tax_treatment IN ('none', 'domestic', 'reverse_charge', 'export', 'exempt'));
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_tax_currency_shape;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_tax_currency_shape CHECK (
    (tax_currency IS NULL AND tax_currency_rate IS NULL AND tax_currency_tax_cents IS NULL)
    OR (tax_currency ~ '^[A-Z]{3}$' AND (tax_currency_rate IS NULL OR tax_currency_rate > 0))
  );
ALTER TABLE billing_credit_note DROP CONSTRAINT IF EXISTS billing_credit_note_legal_mentions_array;
ALTER TABLE billing_credit_note
  ADD CONSTRAINT billing_credit_note_legal_mentions_array CHECK (jsonb_typeof(legal_mentions) = 'array');
ALTER TABLE billing_credit_note_item DROP CONSTRAINT IF EXISTS billing_credit_note_item_amounts_valid;
ALTER TABLE billing_credit_note_item
  ADD CONSTRAINT billing_credit_note_item_amounts_valid CHECK (
    quantity > 0 AND unit_price_cents >= 0 AND total_cents >= 0 AND credited_quantity >= 0
  );
ALTER TABLE billing_credit_note_tax_line DROP CONSTRAINT IF EXISTS billing_credit_note_tax_line_type_known;
ALTER TABLE billing_credit_note_tax_line
  ADD CONSTRAINT billing_credit_note_tax_line_type_known CHECK (tax_type IN ('VAT', 'GST', 'HST', 'PST', 'QST', 'IVA', 'US_SALES_TAX'));
ALTER TABLE billing_credit_note_tax_line DROP CONSTRAINT IF EXISTS billing_credit_note_tax_line_category_known;
ALTER TABLE billing_credit_note_tax_line
  ADD CONSTRAINT billing_credit_note_tax_line_category_known CHECK (category IN ('standard', 'zero_rated', 'exempt', 'reverse_charge', 'outside_scope'));
ALTER TABLE billing_credit_note_tax_line DROP CONSTRAINT IF EXISTS billing_credit_note_tax_line_rate_bounds;
ALTER TABLE billing_credit_note_tax_line
  ADD CONSTRAINT billing_credit_note_tax_line_rate_bounds CHECK (
    rate_percent >= 0 AND rate_percent <= 100 AND (category = 'standard' OR rate_percent = 0)
  );
ALTER TABLE billing_credit_note_tax_line DROP CONSTRAINT IF EXISTS billing_credit_note_tax_line_amounts_nonnegative;
ALTER TABLE billing_credit_note_tax_line
  ADD CONSTRAINT billing_credit_note_tax_line_amounts_nonnegative CHECK (base_cents >= 0 AND tax_cents >= 0);

-- BEGIN generated: calibra_billing_credit_note_status_guard
CREATE OR REPLACE FUNCTION calibra_billing_credit_note_status_guard()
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
    IF NEW.status IN ('DRAFT') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal billing credit note creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A billing credit note is created in DRAFT.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DRAFT', 'ISSUED'),
    ('DRAFT', 'VOID'),
    ('ISSUED', 'VOID')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal billing credit note transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the billing credit note with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_billing_credit_note_status_guard

DROP TRIGGER IF EXISTS billing_credit_note_status_transition_guard ON public.billing_credit_note;
CREATE TRIGGER billing_credit_note_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.billing_credit_note
  FOR EACH ROW EXECUTE FUNCTION calibra_billing_credit_note_status_guard();

CREATE UNIQUE INDEX IF NOT EXISTS method_monte_carlo_run_active_method_uidx
  ON public.method_monte_carlo_run USING btree (method_id)
  WHERE (status IN ('QUEUED', 'RUNNING'));
CREATE UNIQUE INDEX IF NOT EXISTS method_monte_carlo_run_active_organization_uidx
  ON public.method_monte_carlo_run USING btree (organization_id)
  WHERE (status IN ('QUEUED', 'RUNNING'));
ALTER TABLE method_monte_carlo_run DROP CONSTRAINT IF EXISTS method_monte_carlo_run_slots_done_within;
ALTER TABLE method_monte_carlo_run
  ADD CONSTRAINT method_monte_carlo_run_slots_done_within CHECK (slots_done >= 0 AND (slots IS NULL OR slots_done <= slots));
CREATE UNIQUE INDEX IF NOT EXISTS einvoice_transmission_document_open_uidx
  ON public.einvoice_transmission USING btree (billing_document_id, channel)
  WHERE ((billing_document_id IS NOT NULL) AND (status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')));
CREATE UNIQUE INDEX IF NOT EXISTS einvoice_transmission_credit_note_open_uidx
  ON public.einvoice_transmission USING btree (credit_note_id, channel)
  WHERE ((credit_note_id IS NOT NULL) AND (status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')));
CREATE UNIQUE INDEX IF NOT EXISTS einvoice_transmission_payment_receipt_open_uidx
  ON public.einvoice_transmission USING btree (payment_receipt_id, channel)
  WHERE ((payment_receipt_id IS NOT NULL) AND (status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')));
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
ALTER TABLE accounting_contact_link DROP CONSTRAINT IF EXISTS accounting_contact_link_remote_id_present;
ALTER TABLE accounting_contact_link
  ADD CONSTRAINT accounting_contact_link_remote_id_present CHECK (length(remote_id) > 0);
ALTER TABLE einvoice_connection DROP CONSTRAINT IF EXISTS einvoice_connection_environment_known;
ALTER TABLE einvoice_connection
  ADD CONSTRAINT einvoice_connection_environment_known CHECK (environment IN ('sandbox', 'production'));
ALTER TABLE einvoice_connection DROP CONSTRAINT IF EXISTS einvoice_connection_secret_pair;
ALTER TABLE einvoice_connection
  ADD CONSTRAINT einvoice_connection_secret_pair CHECK ((encrypted_secret IS NULL) = (secret_iv IS NULL));
ALTER TABLE einvoice_connection DROP CONSTRAINT IF EXISTS einvoice_connection_config_object;
ALTER TABLE einvoice_connection
  ADD CONSTRAINT einvoice_connection_config_object CHECK (jsonb_typeof(config) = 'object');
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_attempts_nonnegative;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_attempts_nonnegative CHECK (attempts >= 0);
ALTER TABLE einvoice_transmission DROP CONSTRAINT IF EXISTS einvoice_transmission_payload_sha256_shape;
ALTER TABLE einvoice_transmission
  ADD CONSTRAINT einvoice_transmission_payload_sha256_shape CHECK (payload_sha256 ~ '^[a-f0-9]{64}$');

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

-- BEGIN generated: calibra_einvoice_connection_status_guard
CREATE OR REPLACE FUNCTION calibra_einvoice_connection_status_guard()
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
    IF NEW.status IN ('ACTIVE') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal integration creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A integration is created in ACTIVE.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DISABLED', 'ACTIVE'),
    ('ACTION_REQUIRED', 'ACTIVE'),
    ('ACTIVE', 'ACTION_REQUIRED'),
    ('DISABLED', 'ACTION_REQUIRED'),
    ('ACTIVE', 'DISABLED'),
    ('ACTION_REQUIRED', 'DISABLED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal integration transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the integration with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_einvoice_connection_status_guard

DROP TRIGGER IF EXISTS einvoice_connection_status_transition_guard ON public.einvoice_connection;
CREATE TRIGGER einvoice_connection_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.einvoice_connection
  FOR EACH ROW EXECUTE FUNCTION calibra_einvoice_connection_status_guard();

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

-- BEGIN generated: calibra_mark_status_guard
CREATE OR REPLACE FUNCTION calibra_mark_status_guard()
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
    IF NEW.status IN ('available') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal mark creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A mark is created in available.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('available', 'with_technician'),
    ('with_technician', 'available'),
    ('with_technician', 'applied'),
    ('applied', 'with_technician'),
    ('applied', 'removed'),
    ('applied', 'found_broken'),
    ('available', 'spoiled'),
    ('available', 'lost'),
    ('available', 'stolen'),
    ('available', 'returned'),
    ('available', 'cancelled'),
    ('with_technician', 'spoiled'),
    ('with_technician', 'lost'),
    ('with_technician', 'stolen'),
    ('with_technician', 'returned'),
    ('with_technician', 'cancelled'),
    ('spoiled', 'available'),
    ('lost', 'available'),
    ('stolen', 'available'),
    ('returned', 'available'),
    ('cancelled', 'available')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal mark transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the mark with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_mark_status_guard

DROP TRIGGER IF EXISTS mark_status_transition_guard ON public.mark;
CREATE TRIGGER mark_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.mark
  FOR EACH ROW EXECUTE FUNCTION calibra_mark_status_guard();

-- BEGIN generated: calibra_mark_accountability_status_guard
CREATE OR REPLACE FUNCTION calibra_mark_accountability_status_guard()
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
    IF NEW.status IN ('pending', 'not_required') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal mark accountability creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A mark accountability is created in pending, not_required.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('pending', 'reported'),
    ('pending', 'not_required'),
    ('reported', 'pending'),
    ('not_required', 'pending')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal mark accountability transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the mark accountability with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_mark_accountability_status_guard

DROP TRIGGER IF EXISTS mark_accountability_status_transition_guard ON public.mark_accountability;
CREATE TRIGGER mark_accountability_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.mark_accountability
  FOR EACH ROW EXECUTE FUNCTION calibra_mark_accountability_status_guard();

-- BEGIN generated: calibra_mark_notice_status_guard
CREATE OR REPLACE FUNCTION calibra_mark_notice_status_guard()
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
    IF NEW.status IN ('pending') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal mark notice creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A mark notice is created in pending.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('pending', 'communicated'),
    ('pending', 'dismissed'),
    ('communicated', 'pending'),
    ('dismissed', 'pending')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal mark notice transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the mark notice with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_mark_notice_status_guard

DROP TRIGGER IF EXISTS mark_notice_status_transition_guard ON public.mark_notice;
CREATE TRIGGER mark_notice_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.mark_notice
  FOR EACH ROW EXECUTE FUNCTION calibra_mark_notice_status_guard();

DROP TRIGGER IF EXISTS mark_event_append_only ON public.mark_event;
CREATE TRIGGER mark_event_append_only
  BEFORE UPDATE OR DELETE ON public.mark_event
  FOR EACH ROW EXECUTE FUNCTION calibra_append_only();

ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_paper_size_known;
ALTER TABLE organization
  ADD CONSTRAINT organization_paper_size_known CHECK (paper_size IS NULL OR paper_size IN ('A4', 'Letter'));
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_signing_profile_known;
ALTER TABLE organization
  ADD CONSTRAINT organization_signing_profile_known CHECK (
    signing_profile IS NULL OR signing_profile IN (
      'icp_brasil', 'eu_seal_qualified_certificate', 'pades_advanced', 'named_release', 'esign_simple'
    )
  );
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_signing_tsa_url_http;
ALTER TABLE organization
  ADD CONSTRAINT organization_signing_tsa_url_http CHECK (
    signing_tsa_url IS NULL OR (signing_tsa_url ~ '^https?://' AND length(signing_tsa_url) <= 500)
  );
ALTER TABLE organization_signing_certificate DROP CONSTRAINT IF EXISTS organization_signing_certificate_profile_known;
ALTER TABLE organization_signing_certificate
  ADD CONSTRAINT organization_signing_certificate_profile_known CHECK (
    signing_profile IS NULL OR signing_profile IN (
      'icp_brasil', 'eu_seal_qualified_certificate', 'pades_advanced'
    )
  );
ALTER TABLE laboratory_accreditation DROP CONSTRAINT IF EXISTS laboratory_accreditation_body_known;
ALTER TABLE laboratory_accreditation
  ADD CONSTRAINT laboratory_accreditation_body_known CHECK (
    body_code IS NULL OR body_code IN (
      'cgcre', 'a2la', 'anab', 'ias', 'nvlap', 'scc', 'cala', 'ema', 'oaa',
      'ukas', 'dakks', 'cofrac', 'enac', 'accredia', 'belac', 'inab',
      'ipac', 'rva', 'pca', 'aa', 'other'
    )
  );
ALTER TABLE laboratory_accreditation DROP CONSTRAINT IF EXISTS laboratory_accreditation_valid_window;
ALTER TABLE laboratory_accreditation
  ADD CONSTRAINT laboratory_accreditation_valid_window CHECK (
    valid_from IS NULL OR valid_until IS NULL OR valid_from <= valid_until
  );

-- BEGIN generated: calibra_nfse_document_status_guard
CREATE OR REPLACE FUNCTION calibra_nfse_document_status_guard()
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
    IF NEW.status IN ('DRAFT', 'AUTHORIZED') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'calibra: illegal NFS-e creation status %', NEW.status
      USING ERRCODE = 'CF001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'status',
            HINT = 'A NFS-e is created in DRAFT, AUTHORIZED.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) IN (
    ('DRAFT', 'SENT'),
    ('SENT', 'AUTHORIZED'),
    ('SENT', 'REJECTED'),
    ('AUTHORIZED', 'CANCELED'),
    ('AUTHORIZED', 'SUBSTITUTED')
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'calibra: illegal NFS-e transition % -> %', OLD.status, NEW.status
    USING ERRCODE = 'CF001',
          TABLE = TG_TABLE_NAME,
          COLUMN = 'status',
          HINT = 'Move the NFS-e with its lifecycle commands (packages/schemas state machines); an audited repair sets calibra.allow_status_repair = on for one transaction.';
END
$$;
-- END generated: calibra_nfse_document_status_guard
DROP TRIGGER IF EXISTS nfse_document_status_transition_guard ON public.nfse_document;
CREATE TRIGGER nfse_document_status_transition_guard
  BEFORE INSERT OR UPDATE OF status ON public.nfse_document
  FOR EACH ROW EXECUTE FUNCTION calibra_nfse_document_status_guard();
ALTER TABLE service_order_quote_item DROP CONSTRAINT IF EXISTS service_order_quote_item_optional_type;
ALTER TABLE service_order_quote_item
  ADD CONSTRAINT service_order_quote_item_optional_type
  CHECK (NOT optional OR type IN ('part', 'service', 'external_service'));
ALTER TABLE service_order_quote DROP CONSTRAINT IF EXISTS service_order_quote_optionals_on_approval;
ALTER TABLE service_order_quote
  ADD CONSTRAINT service_order_quote_optionals_on_approval
  CHECK (status = 'approved' OR cardinality(approved_optional_item_ids) = 0);
CREATE OR REPLACE FUNCTION calibra_service_order_quote_optionals_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.status = 'approved'
     AND NEW.approved_optional_item_ids IS DISTINCT FROM OLD.approved_optional_item_ids THEN
    RAISE EXCEPTION 'calibra: the optionals of approved quote % do not change', OLD.id
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'approved_optional_item_ids';
  END IF;

  IF cardinality(NEW.approved_optional_item_ids) = 0 THEN
    RETURN NEW;
  END IF;

  IF cardinality(NEW.approved_optional_item_ids) <> (
       SELECT count(DISTINCT chosen) FROM unnest(NEW.approved_optional_item_ids) AS chosen
     )
     OR EXISTS (
       SELECT 1
         FROM unnest(NEW.approved_optional_item_ids) AS chosen(item_id)
        WHERE NOT EXISTS (
          SELECT 1
            FROM service_order_quote_item item
           WHERE item.id = chosen.item_id
             AND item.quote_id = NEW.id
             AND item.organization_id = NEW.organization_id
             AND item.optional
        )
     ) THEN
    RAISE EXCEPTION 'calibra: quote % approved with optionals that are not its optional lines', NEW.id
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'approved_optional_item_ids',
            HINT = 'Approve with the ids of this version''s optional lines, each once.';
  END IF;

  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS service_order_quote_optionals_guard ON public.service_order_quote;
CREATE TRIGGER service_order_quote_optionals_guard
  BEFORE INSERT OR UPDATE OF approved_optional_item_ids ON public.service_order_quote
  FOR EACH ROW EXECUTE FUNCTION calibra_service_order_quote_optionals_guard();

ALTER TABLE "customer_portal_access" DROP CONSTRAINT IF EXISTS "customer_portal_access_one_target";
ALTER TABLE "customer_portal_access" ADD CONSTRAINT "customer_portal_access_one_target"
  CHECK (num_nonnulls("customer_id", "customer_group_id") = 1);
ALTER TABLE "customer_portal_access" DROP CONSTRAINT IF EXISTS "customer_portal_access_status_check";
ALTER TABLE "customer_portal_access" ADD CONSTRAINT "customer_portal_access_status_check"
  CHECK ("status" IN ('active', 'revoked'));
CREATE UNIQUE INDEX IF NOT EXISTS "customer_portal_access_active_customer_uidx"
  ON "customer_portal_access" ("portal_user_id", "customer_id")
  WHERE "status" = 'active' AND "customer_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "customer_portal_access_active_group_uidx"
  ON "customer_portal_access" ("portal_user_id", "customer_group_id")
  WHERE "status" = 'active' AND "customer_group_id" IS NOT NULL;
ALTER TABLE "portal_invitation" DROP CONSTRAINT IF EXISTS "portal_invitation_one_target";
ALTER TABLE "portal_invitation" ADD CONSTRAINT "portal_invitation_one_target"
  CHECK (num_nonnulls("customer_id", "customer_group_id") = 1);
ALTER TABLE "portal_invitation" DROP CONSTRAINT IF EXISTS "portal_invitation_status_check";
ALTER TABLE "portal_invitation" ADD CONSTRAINT "portal_invitation_status_check"
  CHECK ("status" IN ('pending', 'accepted', 'cancelled', 'expired'));
CREATE OR REPLACE FUNCTION calibra_refuse_portal_actor() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public."portal_user" WHERE "id" = NEW."user_id") THEN
    RAISE EXCEPTION 'calibra: a portal user has no % row', TG_TABLE_NAME USING ERRCODE = 'CF002';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION calibra_portal_actor_email() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public."portal_user" WHERE "id" = NEW."id")
     AND NEW."email" <> NEW."id" || '@portal-actor.invalid' THEN
    RAISE EXCEPTION 'calibra: the actor row of a portal user keeps its synthetic e-mail' USING ERRCODE = 'CF002';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS "account_refuse_portal_actor" ON "account";
CREATE TRIGGER "account_refuse_portal_actor" BEFORE INSERT OR UPDATE OF "user_id" ON "account"
  FOR EACH ROW EXECUTE FUNCTION calibra_refuse_portal_actor();
DROP TRIGGER IF EXISTS "passkey_refuse_portal_actor" ON "passkey";
CREATE TRIGGER "passkey_refuse_portal_actor" BEFORE INSERT OR UPDATE OF "user_id" ON "passkey"
  FOR EACH ROW EXECUTE FUNCTION calibra_refuse_portal_actor();
DROP TRIGGER IF EXISTS "session_refuse_portal_actor" ON "session";
CREATE TRIGGER "session_refuse_portal_actor" BEFORE INSERT OR UPDATE OF "user_id" ON "session"
  FOR EACH ROW EXECUTE FUNCTION calibra_refuse_portal_actor();
DROP TRIGGER IF EXISTS "member_refuse_portal_actor" ON "member";
CREATE TRIGGER "member_refuse_portal_actor" BEFORE INSERT OR UPDATE OF "user_id" ON "member"
  FOR EACH ROW EXECUTE FUNCTION calibra_refuse_portal_actor();
DROP TRIGGER IF EXISTS "user_portal_actor_email" ON "user";
CREATE TRIGGER "user_portal_actor_email" BEFORE UPDATE OF "email" ON "user"
  FOR EACH ROW EXECUTE FUNCTION calibra_portal_actor_email();

ALTER TABLE "portal_export_job" DROP CONSTRAINT IF EXISTS "portal_export_job_customer_id_customer_id_fk";
ALTER TABLE "portal_export_job" ADD CONSTRAINT "portal_export_job_customer_id_customer_id_fk"
  FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE cascade;
ALTER TABLE "portal_export_job" DROP CONSTRAINT IF EXISTS "portal_export_job_customer_group_id_customer_group_id_fk";
ALTER TABLE "portal_export_job" ADD CONSTRAINT "portal_export_job_customer_group_id_customer_group_id_fk"
  FOREIGN KEY ("customer_group_id") REFERENCES "public"."customer_group"("id") ON DELETE cascade;
CREATE OR REPLACE FUNCTION calibra_billing_document_number_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF calibra_history_rewrite_allowed()
     OR (calibra_session_is_owner()
         AND coalesce(current_setting('calibra.allow_status_repair', true), '') = 'on') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.document_number IS NOT NULL
     AND NEW.document_number IS DISTINCT FROM OLD.document_number THEN
    RAISE EXCEPTION 'calibra: billing document % keeps its number %', OLD.id, OLD.document_number
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'document_number',
            HINT = 'A billing document is numbered once, when it is issued.';
  END IF;

  IF NEW.status = 'DRAFT' AND NEW.document_number IS NOT NULL THEN
    RAISE EXCEPTION 'calibra: a draft billing document carries no number'
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'document_number',
            HINT = 'The number is assigned when the document is issued.';
  END IF;

  IF NEW.status IN ('ISSUED', 'PAID', 'OVERDUE') AND NEW.document_number IS NULL THEN
    RAISE EXCEPTION 'calibra: an issued billing document carries its number'
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'document_number',
            HINT = 'Issue the document with its lifecycle command, which assigns the next number of its series.';
  END IF;

  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS billing_document_validate_number ON public.billing_document;
CREATE TRIGGER billing_document_validate_number
  BEFORE INSERT OR UPDATE OF status, document_number ON public.billing_document
  FOR EACH ROW EXECUTE FUNCTION calibra_billing_document_number_guard();
CREATE OR REPLACE FUNCTION calibra_billing_credit_note_number_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF calibra_history_rewrite_allowed()
     OR (calibra_session_is_owner()
         AND coalesce(current_setting('calibra.allow_status_repair', true), '') = 'on') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.credit_note_number IS NOT NULL
     AND NEW.credit_note_number IS DISTINCT FROM OLD.credit_note_number THEN
    RAISE EXCEPTION 'calibra: credit note % keeps its number %', OLD.id, OLD.credit_note_number
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'credit_note_number',
            HINT = 'A credit note is numbered once, when it is issued.';
  END IF;

  IF NEW.status = 'DRAFT' AND NEW.credit_note_number IS NOT NULL THEN
    RAISE EXCEPTION 'calibra: a draft credit note carries no number'
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'credit_note_number',
            HINT = 'The number is assigned when the credit note is issued.';
  END IF;

  IF NEW.status = 'ISSUED' AND NEW.credit_note_number IS NULL THEN
    RAISE EXCEPTION 'calibra: an issued credit note carries its number'
      USING ERRCODE = 'P0001',
            TABLE = TG_TABLE_NAME,
            COLUMN = 'credit_note_number',
            HINT = 'Issue the credit note with its lifecycle command, which assigns the next number of its series.';
  END IF;

  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS billing_credit_note_validate_number ON public.billing_credit_note;
CREATE TRIGGER billing_credit_note_validate_number
  BEFORE INSERT OR UPDATE OF status, credit_note_number ON public.billing_credit_note
  FOR EACH ROW EXECUTE FUNCTION calibra_billing_credit_note_number_guard();

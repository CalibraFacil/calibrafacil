-- BEGIN verbatim: search_candidates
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
  v_ids integer[];
  v_table regclass;
  v_cap integer;
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM NULLIF(current_setting('calibra.organization_id', true), '') THEN
    RAISE EXCEPTION 'calibra: search candidates are read only for the organization of the transaction'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_query IS NULL OR p_query = '' THEN
    RAISE EXCEPTION 'calibra: search candidates need a query and a positive limit'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_table := CASE p_entity
    WHEN 'calibration_job' THEN 'public.calibration_job'::regclass
    WHEN 'asset' THEN 'public.asset'::regclass
    WHEN 'asset_code' THEN 'public.asset'::regclass
    WHEN 'asset_intake' THEN 'public.asset'::regclass
    WHEN 'customer' THEN 'public.customer'::regclass
    WHEN 'service_order' THEN 'public.service_order'::regclass
  END;
  IF v_table IS NULL THEN
    RAISE EXCEPTION 'calibra: % has no search candidates', p_entity
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  SELECT least(p_limit, greatest(1000, (c.reltuples / 4)::integer)) INTO v_cap
    FROM pg_catalog.pg_class c WHERE c.oid = v_table;
  CASE p_entity
    WHEN 'calibration_job' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT j.id FROM public.calibration_job j
         WHERE j.organization_id = p_org
           AND (j.job_id ILIKE v_pattern OR j.certificate_name ILIKE v_pattern)
         LIMIT v_cap + 1) s;
    WHEN 'asset' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT a.id FROM public.asset a
         WHERE a.lab_organization_id = p_org
           AND (a.name ILIKE v_pattern OR a.tag ILIKE v_pattern OR a.serial_number ILIKE v_pattern
                OR a.manufacturer ILIKE v_pattern OR a.model ILIKE v_pattern)
         LIMIT v_cap + 1) s;
    WHEN 'asset_code' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT a.id FROM public.asset a
         WHERE a.lab_organization_id = p_org
           AND (a.tag ILIKE v_pattern OR a.serial_number ILIKE v_pattern OR a.name ILIKE v_pattern)
         LIMIT v_cap + 1) s;
    WHEN 'asset_intake' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT a.id FROM public.asset a
         WHERE a.lab_organization_id = p_org
           AND (a.name ILIKE v_pattern OR a.tag ILIKE v_pattern OR a.serial_number ILIKE v_pattern
                OR a.manufacturer ILIKE v_pattern OR a.model ILIKE v_pattern)
        UNION
        SELECT a.id FROM public.asset a
          JOIN public.customer c ON c.id = a.customer_id AND c.lab_organization_id = p_org
         WHERE a.lab_organization_id = p_org AND c.name ILIKE v_pattern
         LIMIT v_cap + 1) s;
    WHEN 'customer' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT c.id FROM public.customer c
         WHERE c.lab_organization_id = p_org
           AND (lower(public.immutable_unaccent(c.name)) LIKE lower(public.immutable_unaccent(v_pattern))
                OR lower(public.immutable_unaccent(c.trade_name)) LIKE lower(public.immutable_unaccent(v_pattern))
                OR c.email ILIKE v_pattern)
        UNION
        SELECT p.customer_id FROM public.party_identifier p
         WHERE p.organization_id = p_org AND p.owner_kind = 'customer' AND p.customer_id IS NOT NULL
           AND (p.display ILIKE v_pattern OR p.value ILIKE v_pattern
                OR (length(v_identifier) >= 3 AND p.value LIKE '%' || v_identifier || '%'))
         LIMIT v_cap + 1) s;
    WHEN 'service_order' THEN
      SELECT array_agg(s.id) INTO v_ids FROM (
        SELECT o.id FROM public.service_order o
         WHERE o.organization_id = p_org AND o.service_order_number ILIKE v_pattern
        UNION
        SELECT o.id FROM public.service_order o
          JOIN public.customer c ON c.id = o.customer_id AND c.lab_organization_id = p_org
         WHERE o.organization_id = p_org AND c.name ILIKE v_pattern
        UNION
        SELECT o.id FROM public.service_order o
          JOIN public.asset a ON a.id = o.asset_id AND a.lab_organization_id = p_org
         WHERE o.organization_id = p_org AND (a.name ILIKE v_pattern OR a.serial_number ILIKE v_pattern)
         LIMIT v_cap + 1) s;
    ELSE
      RAISE EXCEPTION 'calibra: % has no search candidates', p_entity
        USING ERRCODE = 'invalid_parameter_value';
  END CASE;
  IF cardinality(v_ids) > v_cap THEN
    RETURN NULL;
  END IF;
  RETURN coalesce(v_ids, '{}');
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION calibra_search_candidates(text, text, text, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION calibra_search_candidates(text, text, text, integer) TO calibra_app;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS job_job_id_trgm_idx ON calibration_job USING gin (job_id gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS job_certificate_name_trgm_idx ON calibration_job USING gin (certificate_name gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS asset_name_trgm_idx ON asset USING gin (name gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS asset_tag_trgm_idx ON asset USING gin (tag gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS asset_serial_number_trgm_idx ON asset USING gin (serial_number gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS asset_manufacturer_trgm_idx ON asset USING gin (manufacturer gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS asset_model_trgm_idx ON asset USING gin (model gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS service_order_number_trgm_idx ON service_order USING gin (service_order_number gin_trgm_ops);
-- END verbatim: search_candidates

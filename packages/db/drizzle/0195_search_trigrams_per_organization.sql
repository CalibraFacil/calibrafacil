DROP INDEX IF EXISTS job_job_id_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS job_certificate_name_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS asset_name_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS asset_tag_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS asset_serial_number_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS asset_manufacturer_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS asset_model_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS service_order_number_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS customer_name_unaccent_trgm_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS customer_trade_name_unaccent_trgm_idx;
--> statement-breakpoint
-- BEGIN verbatim: search_candidates
CREATE OR REPLACE FUNCTION calibra_org_trigrams(p_org text, p_texts text[])
RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$
  SELECT coalesce(array_agg(DISTINCT p_org || ':' || t.trigram), '{}')
    FROM unnest(p_texts) AS v(value), unnest(public.show_trgm(v.value)) AS t(trigram)
   WHERE length(t.trigram) = 3 AND strpos(t.trigram, ' ') = 0
$$;
--> statement-breakpoint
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
--> statement-breakpoint
REVOKE ALL ON FUNCTION calibra_search_candidates(text, text, text, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION calibra_search_candidates(text, text, text, integer) TO calibra_app;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS calibration_job_search_trigram_idx ON calibration_job
  USING gin (calibra_org_trigrams(organization_id, ARRAY[job_id, certificate_name])) WITH (fastupdate = off);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS asset_search_trigram_idx ON asset
  USING gin (calibra_org_trigrams(lab_organization_id, ARRAY[name, tag, serial_number, manufacturer, model])) WITH (fastupdate = off);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS customer_search_trigram_idx ON customer
  USING gin (calibra_org_trigrams(lab_organization_id, ARRAY[immutable_unaccent(name), immutable_unaccent(trade_name), immutable_unaccent(email)])) WITH (fastupdate = off);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS service_order_search_trigram_idx ON service_order
  USING gin (calibra_org_trigrams(organization_id, ARRAY[service_order_number])) WITH (fastupdate = off);
-- END verbatim: search_candidates

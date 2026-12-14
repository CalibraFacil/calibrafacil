SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
LOCK TABLE public.job_audit_log IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
ALTER TABLE public.job_audit_log
  ADD COLUMN IF NOT EXISTS chain_seq bigint,
  ADD COLUMN IF NOT EXISTS prev_hash bytea,
  ADD COLUMN IF NOT EXISTS row_hash bytea;
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
CREATE OR REPLACE FUNCTION calibra_audit_chain_verify(p_table text, p_org text)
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
              lag(t.chain_seq) OVER w AS lag_seq,
              lag(t.row_hash) OVER w AS lag_hash,
              public.calibra_audit_chain_hash(%2$L, t.chain_seq, t.prev_hash, to_jsonb(t)) AS recomputed
         FROM public.%1$I t
        WHERE t.organization_id = $1 AND t.chain_seq IS NOT NULL
       WINDOW w AS (ORDER BY t.chain_seq)
     ), breaks AS (
       SELECT c.row_id, c.seq,
              CASE
                WHEN c.seq IS DISTINCT FROM coalesce(c.lag_seq, 0) + 1 THEN ''sequence_gap''
                WHEN c.prev_hash IS DISTINCT FROM c.lag_hash THEN ''prev_hash_mismatch''
                WHEN c.row_hash IS DISTINCT FROM c.recomputed THEN ''row_hash_mismatch''
              END AS kind,
              CASE
                WHEN c.seq IS DISTINCT FROM coalesce(c.lag_seq, 0) + 1 THEN NULL
                WHEN c.prev_hash IS DISTINCT FROM c.lag_hash THEN c.lag_hash
                ELSE c.recomputed
              END AS expected,
              CASE
                WHEN c.seq IS DISTINCT FROM coalesce(c.lag_seq, 0) + 1 THEN NULL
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
    USING p_org;
END
$$;
--> statement-breakpoint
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
--> statement-breakpoint
SELECT public.calibra_audit_chain_backfill('job_audit_log');
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS job_audit_log_org_chain_seq_uidx
  ON public.job_audit_log USING btree (organization_id, chain_seq);
--> statement-breakpoint
DROP TRIGGER IF EXISTS job_audit_log_hash_chain ON public.job_audit_log;
CREATE TRIGGER job_audit_log_hash_chain
  BEFORE INSERT ON public.job_audit_log
  FOR EACH ROW EXECUTE FUNCTION calibra_audit_chain_before_insert();

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION immutable_unaccent(text)
RETURNS text AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT;

CREATE INDEX IF NOT EXISTS "customer_name_unaccent_trgm_idx"
  ON "customer" USING gin (lower(immutable_unaccent("name")) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "customer_trade_name_unaccent_trgm_idx"
  ON "customer" USING gin (lower(immutable_unaccent("trade_name")) gin_trgm_ops);

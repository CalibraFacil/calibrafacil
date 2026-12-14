-- The laboratory's time zone becomes a setting (Settings → Laboratório).
--
-- Until now every laboratory read its calendar in one constant zone,
-- America/Sao_Paulo: which day an instant belongs to ("today", overdue, the
-- certificate number's year and month), and how moments are shown on screens,
-- e-mails, PDFs and the portal. A laboratory abroad (Montreal) saw and certified
-- its dates in São Paulo time.
--
-- time_zone: an IANA zone name, validated by the API against the runtime's
-- zones (`isSupportedTimeZone` in @calibra-facil/shared). Every existing
-- laboratory keeps America/Sao_Paulo, so nothing it shows or issues changes.
-- Changing the zone never rewrites a stored value: instants stay instants,
-- `date` columns stay the calendar days they name, and an approved
-- certificate keeps the zone frozen in its `certificate_input`.
--
-- Days a person picks are stored as days. These columns name a CALENDAR DAY (a
-- CAPA's detection and due dates, an accredited scope line's validity, a
-- competence's expiry, a training's dates, a proficiency test's dates and plan
-- due date, a calibration request's due and preferred visit dates, an
-- agreement's effective dates, an instrument's installation date, a warranty,
-- an OOT impact's affected period, the customer's own OOT assessment period)
-- but were timestamps holding the instant a browser produced: local midnight
-- or local noon in the browser's zone. Read on
-- the server with the São Paulo assumption, a day picked east of UTC−3 (Lisbon,
-- Berlin, Kolkata, Auckland) became the day before. They become `date`, like
-- the columns of 0116, and the API now receives the day itself ("2026-10-15").
--
-- The day an existing value names is the rule the screens already use
-- (`getDateOnlyDay`): an exact-UTC-midnight value names its UTC day; any other
-- instant names its day in the laboratory's zone, which is America/Sao_Paulo
-- for every laboratory at this point (the column above was added in this same
-- migration with that default), so the literal is exact.
--
-- ALTER COLUMN ... TYPE rewrites the table without firing row triggers, so no
-- immutability or status guard sees an edit; an unchanged day compares equal
-- in their to_jsonb(OLD)/to_jsonb(NEW) checks. Postgres rebuilds the indexes
-- (accredited_scope_line_valid_until_idx in sql/schema-extras.sql included).
--
-- Idempotent: a column that is already `date` (or does not exist) is skipped.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "time_zone" text DEFAULT 'America/Sao_Paulo' NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'corrective_action'
       AND c.column_name = 'detection_date'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "corrective_action" ALTER COLUMN "detection_date" TYPE date USING (CASE WHEN "detection_date" = date_trunc('day', "detection_date") THEN "detection_date"::date ELSE (("detection_date" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'corrective_action'
       AND c.column_name = 'due_date'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "corrective_action" ALTER COLUMN "due_date" TYPE date USING (CASE WHEN "due_date" = date_trunc('day', "due_date") THEN "due_date"::date ELSE (("due_date" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'accredited_scope_line'
       AND c.column_name = 'valid_from'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "accredited_scope_line" ALTER COLUMN "valid_from" TYPE date USING (CASE WHEN "valid_from" = date_trunc('day', "valid_from") THEN "valid_from"::date ELSE (("valid_from" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'accredited_scope_line'
       AND c.column_name = 'valid_until'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "accredited_scope_line" ALTER COLUMN "valid_until" TYPE date USING (CASE WHEN "valid_until" = date_trunc('day', "valid_until") THEN "valid_until"::date ELSE (("valid_until" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'personnel_competence'
       AND c.column_name = 'expires_at'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "personnel_competence" ALTER COLUMN "expires_at" TYPE date USING (CASE WHEN "expires_at" = date_trunc('day', "expires_at") THEN "expires_at"::date ELSE (("expires_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'training_record'
       AND c.column_name = 'start_date'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "training_record" ALTER COLUMN "start_date" TYPE date USING (CASE WHEN "start_date" = date_trunc('day', "start_date") THEN "start_date"::date ELSE (("start_date" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'training_record'
       AND c.column_name = 'end_date'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "training_record" ALTER COLUMN "end_date" TYPE date USING (CASE WHEN "end_date" = date_trunc('day', "end_date") THEN "end_date"::date ELSE (("end_date" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'proficiency_test'
       AND c.column_name = 'registration_date'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "proficiency_test" ALTER COLUMN "registration_date" TYPE date USING (CASE WHEN "registration_date" = date_trunc('day', "registration_date") THEN "registration_date"::date ELSE (("registration_date" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'proficiency_test'
       AND c.column_name = 'participation_date'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "proficiency_test" ALTER COLUMN "participation_date" TYPE date USING (CASE WHEN "participation_date" = date_trunc('day', "participation_date") THEN "participation_date"::date ELSE (("participation_date" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'pt_plan_item'
       AND c.column_name = 'next_due_at'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "pt_plan_item" ALTER COLUMN "next_due_at" TYPE date USING (CASE WHEN "next_due_at" = date_trunc('day', "next_due_at") THEN "next_due_at"::date ELSE (("next_due_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'calibration_request'
       AND c.column_name = 'requested_due_date'
  ) = 'timestamp with time zone' THEN
    ALTER TABLE "calibration_request" ALTER COLUMN "requested_due_date" TYPE date USING (CASE WHEN ("requested_due_date" AT TIME ZONE 'UTC') = date_trunc('day', "requested_due_date" AT TIME ZONE 'UTC') THEN ("requested_due_date" AT TIME ZONE 'UTC')::date ELSE ("requested_due_date" AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'calibration_request'
       AND c.column_name = 'preferred_visit_date'
  ) = 'timestamp with time zone' THEN
    ALTER TABLE "calibration_request" ALTER COLUMN "preferred_visit_date" TYPE date USING (CASE WHEN ("preferred_visit_date" AT TIME ZONE 'UTC') = date_trunc('day', "preferred_visit_date" AT TIME ZONE 'UTC') THEN ("preferred_visit_date" AT TIME ZONE 'UTC')::date ELSE ("preferred_visit_date" AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'commercial_agreement'
       AND c.column_name = 'effective_from'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "commercial_agreement" ALTER COLUMN "effective_from" TYPE date USING (CASE WHEN "effective_from" = date_trunc('day', "effective_from") THEN "effective_from"::date ELSE (("effective_from" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'commercial_agreement'
       AND c.column_name = 'effective_to'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "commercial_agreement" ALTER COLUMN "effective_to" TYPE date USING (CASE WHEN "effective_to" = date_trunc('day', "effective_to") THEN "effective_to"::date ELSE (("effective_to" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'asset'
       AND c.column_name = 'installed_at'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "asset" ALTER COLUMN "installed_at" TYPE date USING (CASE WHEN "installed_at" = date_trunc('day', "installed_at") THEN "installed_at"::date ELSE (("installed_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'service_order'
       AND c.column_name = 'warranty_until'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "service_order" ALTER COLUMN "warranty_until" TYPE date USING (CASE WHEN "warranty_until" = date_trunc('day', "warranty_until") THEN "warranty_until"::date ELSE (("warranty_until" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'service_order_quote_item'
       AND c.column_name = 'warranty_until'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "service_order_quote_item" ALTER COLUMN "warranty_until" TYPE date USING (CASE WHEN "warranty_until" = date_trunc('day', "warranty_until") THEN "warranty_until"::date ELSE (("warranty_until" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'oot_impact_assessment'
       AND c.column_name = 'affected_from'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "oot_impact_assessment" ALTER COLUMN "affected_from" TYPE date USING (CASE WHEN "affected_from" = date_trunc('day', "affected_from") THEN "affected_from"::date ELSE (("affected_from" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'oot_impact_assessment'
       AND c.column_name = 'affected_to'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "oot_impact_assessment" ALTER COLUMN "affected_to" TYPE date USING (CASE WHEN "affected_to" = date_trunc('day', "affected_to") THEN "affected_to"::date ELSE (("affected_to" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'asset_oot_impact_assessment'
       AND c.column_name = 'affected_period_start'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "asset_oot_impact_assessment" ALTER COLUMN "affected_period_start" TYPE date USING (CASE WHEN "affected_period_start" = date_trunc('day', "affected_period_start") THEN "affected_period_start"::date ELSE (("affected_period_start" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'asset_oot_impact_assessment'
       AND c.column_name = 'affected_period_end'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "asset_oot_impact_assessment" ALTER COLUMN "affected_period_end" TYPE date USING (CASE WHEN "affected_period_end" = date_trunc('day', "affected_period_end") THEN "affected_period_end"::date ELSE (("affected_period_end" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;

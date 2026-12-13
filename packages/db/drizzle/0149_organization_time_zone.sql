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
-- Idempotent.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "time_zone" text DEFAULT 'America/Sao_Paulo' NOT NULL;

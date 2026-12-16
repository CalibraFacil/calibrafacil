SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
UPDATE "billing_document" SET "document_number" = NULL WHERE "status" = 'DRAFT' AND "document_number" IS NOT NULL;
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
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

SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "service_order_quote_item" ADD COLUMN IF NOT EXISTS "optional" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "service_order_quote_item" ADD COLUMN IF NOT EXISTS "code" text;
--> statement-breakpoint
ALTER TABLE "service_order_quote" ADD COLUMN IF NOT EXISTS "approved_optional_item_ids" integer[] DEFAULT '{}'::integer[] NOT NULL;
--> statement-breakpoint
ALTER TABLE "service_order_quote" ADD COLUMN IF NOT EXISTS "approved_pdf_r2_key" text;
--> statement-breakpoint
ALTER TABLE service_order_quote_item DROP CONSTRAINT IF EXISTS service_order_quote_item_optional_type;
--> statement-breakpoint
ALTER TABLE service_order_quote_item
  ADD CONSTRAINT service_order_quote_item_optional_type
  CHECK (NOT optional OR type IN ('part', 'service', 'external_service'));
--> statement-breakpoint
ALTER TABLE service_order_quote DROP CONSTRAINT IF EXISTS service_order_quote_optionals_on_approval;
--> statement-breakpoint
ALTER TABLE service_order_quote
  ADD CONSTRAINT service_order_quote_optionals_on_approval
  CHECK (status = 'approved' OR cardinality(approved_optional_item_ids) = 0);
--> statement-breakpoint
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
--> statement-breakpoint
DROP TRIGGER IF EXISTS service_order_quote_optionals_guard ON public.service_order_quote;
--> statement-breakpoint
CREATE TRIGGER service_order_quote_optionals_guard
  BEFORE INSERT OR UPDATE OF approved_optional_item_ids ON public.service_order_quote
  FOR EACH ROW EXECUTE FUNCTION calibra_service_order_quote_optionals_guard();

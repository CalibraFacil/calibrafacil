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

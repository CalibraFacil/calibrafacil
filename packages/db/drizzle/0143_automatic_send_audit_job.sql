SET LOCAL lock_timeout = '5s';

ALTER TABLE automatic_send_audit_log
  ADD COLUMN IF NOT EXISTS calibration_job_id integer;

CREATE INDEX IF NOT EXISTS automatic_send_audit_job_idx
  ON automatic_send_audit_log (calibration_job_id, service_order_id);

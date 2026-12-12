-- The automatic send on "Certificado aprovado" fires when the certificate is
-- issued (the worker's render moved the job GENERATING_PDF -> APPROVED and wrote
-- its ISSUED certificate event), no longer at the approval, when the
-- calibration is still GENERATING_PDF and the order's billing refuses it as
-- pending. The API reads the ISSUED events and evaluates each order of the
-- calibration once: the audit row now names the calibration whose issuance
-- fired it, and an (order, calibration) pair with a row is never fired again
-- (a redelivered render, a retry, or the sweep and the in-process hook both
-- seeing one issuance).
--
-- A soft reference, like the row's organization: the evidence outlives the job.
-- Existing rows keep NULL (fired at an approval, before this change).
SET LOCAL lock_timeout = '5s';

ALTER TABLE automatic_send_audit_log
  ADD COLUMN IF NOT EXISTS calibration_job_id integer;

CREATE INDEX IF NOT EXISTS automatic_send_audit_job_idx
  ON automatic_send_audit_log (calibration_job_id, service_order_id);

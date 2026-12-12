-- The `automatic-send` cron (every five minutes) lists the ISSUED certificate
-- events of the last two days across every laboratory. The event table is
-- append-only and had indexes only by certificate, job and organization, so
-- each run scanned all of it. This index serves the window read
-- (event = 'ISSUED' AND occurred_at in the window, oldest first).
--
-- Also from this change (no DDL): a "Certificado aprovado" automatic send that
-- finds the order not ready for billing, another calibration of it pending, or
-- its quote possibly repeating a calibration writes a non-final audit row
-- (deferred_order_not_ready, deferred_calibrations_pending,
-- skipped_review_needed); the cron evaluates such an (order, calibration) pair
-- again once the order is billable with its calibrations settled. Only a final
-- outcome closes the pair.
SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS issued_certificate_status_event_event_occurred_idx
  ON issued_certificate_status_event (event, occurred_at);

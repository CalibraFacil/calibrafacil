SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS issued_certificate_status_event_event_occurred_idx
  ON issued_certificate_status_event (event, occurred_at);

export const migration0025OutboxOrderingAndDiscard = {
  id: 25,
  name: "outbox_ordering_and_discard",
  sql: `
ALTER TABLE outbox ADD COLUMN blocked_by_event_id TEXT;
ALTER TABLE outbox ADD COLUMN blocked_at TEXT;
ALTER TABLE outbox ADD COLUMN discarded_by TEXT;
ALTER TABLE outbox ADD COLUMN discard_reason TEXT;

ALTER TABLE sync_conflicts ADD COLUMN resolved_by TEXT;
ALTER TABLE sync_conflicts ADD COLUMN resolution_reason TEXT;

CREATE TABLE IF NOT EXISTS sync_aggregate_versions (
  aggregate_kind TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  remote_version INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (aggregate_kind, aggregate_id)
);

CREATE INDEX IF NOT EXISTS domain_events_aggregate_sequence_idx
  ON domain_events (aggregate_kind, aggregate_id, sequence);
CREATE INDEX IF NOT EXISTS outbox_blocked_by_idx
  ON outbox (blocked_by_event_id)
  WHERE blocked_by_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS outbox_event_id_idx ON outbox (event_id);
`,
};

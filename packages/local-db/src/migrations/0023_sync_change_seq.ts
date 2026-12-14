export const migration0023SyncChangeSeq = {
  id: 23,
  name: "sync_change_seq",
  sql: `
ALTER TABLE sync_skipped_rows ADD COLUMN resume_cursor TEXT;

CREATE TABLE IF NOT EXISTS sync_bootstrap_seen (
  entity_type TEXT NOT NULL,
  remote_id INTEGER NOT NULL,
  PRIMARY KEY (entity_type, remote_id)
);
`,
};

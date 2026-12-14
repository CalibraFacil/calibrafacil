export const migration0020SyncSkippedRows = {
  id: 20,
  name: "sync_skipped_rows",
  sql: `
CREATE TABLE IF NOT EXISTS sync_skipped_rows (
  entity_type TEXT NOT NULL,
  local_id TEXT NOT NULL,
  remote_id INTEGER NOT NULL,
  cloud_updated_at TEXT,
  skipped_at TEXT NOT NULL,
  PRIMARY KEY (entity_type, local_id)
);
`,
};

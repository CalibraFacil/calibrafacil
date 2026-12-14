export const migration0014SyncBaseVersionAnchor = {
  id: 14,
  name: "sync_base_version_anchor",
  sql: `
ALTER TABLE assets ADD COLUMN remote_base_updated_at TEXT;
ALTER TABLE customers ADD COLUMN remote_base_updated_at TEXT;
ALTER TABLE service_order_executions ADD COLUMN remote_base_updated_at TEXT;
`,
};

export const migration0019LocalDatabaseOwner = {
  id: 19,
  name: "local_database_owner",
  sql: `
CREATE TABLE IF NOT EXISTS local_database_owner (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  user_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  claimed_at TEXT NOT NULL
);
`,
};

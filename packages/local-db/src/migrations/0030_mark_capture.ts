export const migration0030MarkCapture = {
  id: 30,
  name: "mark_capture",
  sql: `
CREATE TABLE IF NOT EXISTS job_marks_packs (
  job_key TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS held_marks (
  id INTEGER PRIMARY KEY,
  organization_id TEXT NOT NULL,
  holder_user_id TEXT NOT NULL,
  mark_type TEXT NOT NULL,
  number TEXT NOT NULL,
  display_number TEXT NOT NULL,
  status TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS held_marks_holder_idx ON held_marks (organization_id, holder_user_id, status);
CREATE TABLE IF NOT EXISTS local_mark_entries (
  client_entry_id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  job_key TEXT NOT NULL,
  event_id TEXT NOT NULL,
  entry_json TEXT NOT NULL,
  performed_by_user_id TEXT,
  created_at TEXT NOT NULL,
  synced INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS local_mark_entries_job_idx ON local_mark_entries (job_key, synced);
DROP TRIGGER IF EXISTS held_marks_status_insert_guard;
CREATE TRIGGER held_marks_status_insert_guard
BEFORE INSERT ON held_marks
WHEN NEW.status NOT IN ('with_technician')
BEGIN
  SELECT RAISE(ABORT, 'illegal mark creation status');
END;
DROP TRIGGER IF EXISTS held_marks_status_transition_guard;
CREATE TRIGGER held_marks_status_transition_guard
BEFORE UPDATE OF status ON held_marks
WHEN NEW.status IS NOT OLD.status
  AND (OLD.status || '>' || NEW.status) NOT IN ('available>with_technician', 'with_technician>available', 'with_technician>applied', 'applied>with_technician', 'applied>removed', 'applied>found_broken', 'available>spoiled', 'available>lost', 'available>stolen', 'available>returned', 'available>cancelled', 'with_technician>spoiled', 'with_technician>lost', 'with_technician>stolen', 'with_technician>returned', 'with_technician>cancelled', 'spoiled>available', 'lost>available', 'stolen>available', 'returned>available', 'cancelled>available')
BEGIN
  SELECT RAISE(ABORT, 'illegal mark transition');
END;
ALTER TABLE service_orders DROP COLUMN affixed_sealing_mark_number;
ALTER TABLE service_orders DROP COLUMN inmetro_repair_mark_number;
`,
};

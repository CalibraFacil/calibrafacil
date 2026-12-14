export const migration0028RecordPublicIds = {
  id: 28,
  name: "record_public_ids",
  sql: `
ALTER TABLE customers ADD COLUMN public_id TEXT;
ALTER TABLE assets ADD COLUMN public_id TEXT;
ALTER TABLE services ADD COLUMN public_id TEXT;
ALTER TABLE published_methods ADD COLUMN public_id TEXT;
ALTER TABLE reference_standards ADD COLUMN public_id TEXT;
ALTER TABLE calibration_jobs ADD COLUMN public_id TEXT;
CREATE INDEX IF NOT EXISTS idx_customers_public_id ON customers (public_id);
CREATE INDEX IF NOT EXISTS idx_assets_public_id ON assets (public_id);
CREATE INDEX IF NOT EXISTS idx_services_public_id ON services (public_id);
CREATE INDEX IF NOT EXISTS idx_published_methods_public_id
  ON published_methods (public_id);
CREATE INDEX IF NOT EXISTS idx_reference_standards_public_id
  ON reference_standards (public_id);
CREATE INDEX IF NOT EXISTS idx_calibration_jobs_public_id
  ON calibration_jobs (public_id);
`,
};

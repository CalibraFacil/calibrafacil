export const migration0011AssetLegalMetrologyRegime = {
  id: 11,
  name: "asset_legal_metrology_regime",
  sql: `
ALTER TABLE assets ADD COLUMN metrology_regime TEXT NOT NULL DEFAULT 'INDUSTRIAL';
ALTER TABLE assets ADD COLUMN regulated_interval TEXT;
ALTER TABLE assets ADD COLUMN next_legal_verification_date TEXT;
ALTER TABLE assets ADD COLUMN installed_at TEXT;
`,
};

export const migration0032PublishedMethodEngineIdentity = {
  id: 32,
  name: "published_method_engine_identity",
  sql: `
ALTER TABLE published_methods DROP COLUMN engine_options_fingerprint;
ALTER TABLE published_methods ADD COLUMN engine_contract_version TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE published_methods ADD COLUMN engine_module_sha256 TEXT NOT NULL DEFAULT 'unknown';
`,
};

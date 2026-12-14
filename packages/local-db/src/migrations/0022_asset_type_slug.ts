export const migration0022AssetTypeSlug = {
  id: 22,
  name: "asset_type_slug",
  sql: `
ALTER TABLE asset_types ADD COLUMN slug TEXT;
`,
};

export const migration0028CustomerCountryIdentifiers = {
  id: 28,
  name: "customer_country_identifiers",
  sql: `
ALTER TABLE customers ADD COLUMN country TEXT;
ALTER TABLE customers ADD COLUMN identifiers_json TEXT;
`,
};

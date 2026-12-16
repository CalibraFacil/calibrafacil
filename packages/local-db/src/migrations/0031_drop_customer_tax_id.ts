export const migration0031DropCustomerTaxId = {
  id: 31,
  name: "drop_customer_tax_id",
  sql: `
ALTER TABLE customers DROP COLUMN tax_id;
`,
};

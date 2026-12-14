export const migration0027QuoteOptionals = {
  id: 27,
  name: "quote_optionals",
  sql: `
ALTER TABLE service_order_quote_items ADD COLUMN optional INTEGER NOT NULL DEFAULT 0;
ALTER TABLE service_order_quote_items ADD COLUMN code TEXT;
ALTER TABLE service_order_quotes ADD COLUMN approved_optional_item_ids_json TEXT NOT NULL DEFAULT '[]';
`,
};

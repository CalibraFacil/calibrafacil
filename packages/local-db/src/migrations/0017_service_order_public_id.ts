export const migration0017ServiceOrderPublicId = {
  id: 17,
  name: "service_order_public_id",
  sql: `
ALTER TABLE service_orders ADD COLUMN public_id TEXT;
CREATE INDEX IF NOT EXISTS idx_service_orders_public_id
  ON service_orders (public_id);
`,
};

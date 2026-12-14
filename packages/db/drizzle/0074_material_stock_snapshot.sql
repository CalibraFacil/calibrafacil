ALTER TABLE "material" ADD COLUMN IF NOT EXISTS "stock_quantity" real;
--> statement-breakpoint
ALTER TABLE "material" ADD COLUMN IF NOT EXISTS "stock_synced_at" timestamp;

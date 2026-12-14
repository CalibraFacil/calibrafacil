CREATE TABLE IF NOT EXISTS "legal_metrology_regulation" (
	"id" serial PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"kind" text NOT NULL,
	"value_months" integer,
	"by_technology" jsonb,
	"anchor" text,
	"operationalized_by_delegate" boolean DEFAULT false NOT NULL,
	"regulation_reference" text NOT NULL,
	"provenance" text NOT NULL,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "legal_metrology_regulation_category_uidx" ON "legal_metrology_regulation" USING btree ("category");

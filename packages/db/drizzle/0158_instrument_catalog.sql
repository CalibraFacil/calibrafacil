CREATE TABLE IF NOT EXISTS "instrument_manufacturer" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"country" text,
	"cnpj" text,
	"search_text" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "instrument_brand" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"manufacturer_id" text CONSTRAINT "instrument_brand_manufacturer_id_instrument_manufacturer_id_fk" REFERENCES "instrument_manufacturer"("id") ON DELETE restrict,
	"asset_type_slugs" text[] DEFAULT '{}'::text[] NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"search_text" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "instrument_brand_asset_types_idx" ON "instrument_brand" USING gin ("asset_type_slugs");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "instrument_model" (
	"id" text PRIMARY KEY NOT NULL,
	"brand_id" text NOT NULL CONSTRAINT "instrument_model_brand_id_instrument_brand_id_fk" REFERENCES "instrument_brand"("id") ON DELETE restrict,
	"name" text NOT NULL,
	"family" boolean DEFAULT false NOT NULL,
	"name_pattern" text,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"asset_type_slugs" text[] NOT NULL,
	"part" text DEFAULT 'instrument' NOT NULL,
	"default_specs" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	"review" text DEFAULT 'accepted' NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	"source_note" text DEFAULT '' NOT NULL,
	"search_text" text DEFAULT '' NOT NULL,
	"reviewed_by_user_id" text CONSTRAINT "instrument_model_reviewed_by_user_id_user_id_fk" REFERENCES "user"("id") ON DELETE set null,
	"reviewed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "instrument_model_part_check" CHECK ("part" in ('instrument', 'indicator', 'load_cell')),
	CONSTRAINT "instrument_model_review_check" CHECK ("review" in ('accepted', 'pending', 'rejected')),
	CONSTRAINT "instrument_model_source_check" CHECK ("source" in ('inmetro', 'inmetro_sync', 'manual')),
	CONSTRAINT "instrument_model_pattern_check" CHECK ("name_pattern" is null or "family")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "instrument_model_brand_idx" ON "instrument_model" USING btree ("brand_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "instrument_model_asset_types_idx" ON "instrument_model" USING gin ("asset_type_slugs");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "instrument_model_pending_idx" ON "instrument_model" USING btree ("review") WHERE "review" = 'pending';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inmetro_type_approval" (
	"id" text PRIMARY KEY NOT NULL,
	"seq_ato" integer NOT NULL,
	"number" integer NOT NULL,
	"year" integer NOT NULL,
	"issued_on" date NOT NULL,
	"status" text NOT NULL,
	"category" text NOT NULL,
	"ementa" text NOT NULL,
	"list" text NOT NULL,
	"pdf_url" text,
	"parent_id" text CONSTRAINT "inmetro_type_approval_parent_id_inmetro_type_approval_id_fk" REFERENCES "inmetro_type_approval"("id") ON DELETE restrict,
	"requerente" text,
	"requerente_cnpj" text,
	"fabricante" text,
	"country" text,
	"parse_confidence" numeric(2, 1) DEFAULT 0 NOT NULL,
	"retrieved_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "inmetro_type_approval_status_check" CHECK ("status" in ('em_vigor', 'revisto', 'expirado', 'revogado'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "inmetro_type_approval_seq_ato_uidx" ON "inmetro_type_approval" USING btree ("seq_ato");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "inmetro_type_approval_number_idx" ON "inmetro_type_approval" USING btree ("number", "year");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "instrument_model_approval" (
	"model_id" text NOT NULL CONSTRAINT "instrument_model_approval_model_id_instrument_model_id_fk" REFERENCES "instrument_model"("id") ON DELETE restrict,
	"approval_id" text NOT NULL CONSTRAINT "instrument_model_approval_approval_id_inmetro_type_approval_id_" REFERENCES "inmetro_type_approval"("id") ON DELETE restrict,
	"role" text NOT NULL,
	CONSTRAINT "instrument_model_approval_pk" PRIMARY KEY ("model_id", "approval_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "instrument_model_approval_approval_idx" ON "instrument_model_approval" USING btree ("approval_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inmetro_catalog_sync_run" (
	"id" serial PRIMARY KEY NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp,
	"outcome" text,
	"acts_new" integer DEFAULT 0 NOT NULL,
	"models_new" integer DEFAULT 0 NOT NULL,
	"pages_read" integer DEFAULT 0 NOT NULL,
	"pdfs_read" integer DEFAULT 0 NOT NULL,
	"backfill" jsonb,
	"note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "model_id" text CONSTRAINT "asset_model_id_instrument_model_id_fk" REFERENCES "instrument_model"("id") ON DELETE restrict;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "asset_model_id_idx" ON "asset" USING btree ("model_id");
--> statement-breakpoint
UPDATE "asset_type"
SET "definition" = (
	SELECT jsonb_agg(field.value ORDER BY field.position, field.inserted)
	FROM (
		SELECT existing.value, existing.position, 0 AS inserted
		FROM jsonb_array_elements("asset_type"."definition") WITH ORDINALITY AS existing(value, position)
		UNION ALL
		SELECT added.value,
			COALESCE(
				(SELECT anchor.position FROM jsonb_array_elements("asset_type"."definition") WITH ORDINALITY AS anchor(value, position) WHERE anchor.value->>'key' = 'resolution'),
				jsonb_array_length("asset_type"."definition")
			),
			added.inserted
		FROM jsonb_array_elements('[
			{"key": "accuracyClass", "label": "Classe de exatidão", "type": "select", "options": ["I", "II", "III", "IIII"], "required": false},
			{"key": "verificationScaleInterval", "label": "Divisão de verificação (e)", "type": "number", "unit": "g", "required": false},
			{"key": "minimumCapacity", "label": "Carga mínima (Min)", "type": "number", "unit": "g", "required": false},
			{"key": "verificationScaleIntervals", "label": "Número de divisões (n)", "type": "number", "required": false}
		]'::jsonb) WITH ORDINALITY AS added(value, inserted)
	) AS field
),
"updated_at" = now()
WHERE "slug" = 'balanca-digital'
	AND NOT "definition" @> '[{"key": "accuracyClass"}]'::jsonb;
--> statement-breakpoint
DO $$
BEGIN
	IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'calibra_app') THEN
-- BEGIN generated: calibra_read_only_global_grants
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."inmetro_catalog_sync_run" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."inmetro_type_approval" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_brand" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_manufacturer" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_model" FROM calibra_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."instrument_model_approval" FROM calibra_app;
-- END generated: calibra_read_only_global_grants
	END IF;
END
$$;

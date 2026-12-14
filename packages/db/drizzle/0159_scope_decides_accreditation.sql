SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "accredited_scope_line" ADD COLUMN IF NOT EXISTS "asset_type_id" integer;
--> statement-breakpoint
ALTER TABLE "accredited_scope_line" ADD COLUMN IF NOT EXISTS "method_root_ids" integer[];
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "accredited_scope_line"
    ADD CONSTRAINT "accredited_scope_line_asset_type_id_asset_type_id_fk"
    FOREIGN KEY ("asset_type_id") REFERENCES "public"."asset_type"("id")
    ON DELETE no action ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
WITH RECURSIVE lineage AS (
  SELECT m."id", m."organization_id", m."id" AS root_id
  FROM "calibration_method" AS m
  WHERE m."parent_id" IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM "calibration_method" AS p
       WHERE p."id" = m."parent_id"
         AND p."organization_id" = m."organization_id"
     )
  UNION ALL
  SELECT c."id", c."organization_id", l.root_id
  FROM "calibration_method" AS c
  JOIN lineage AS l
    ON c."parent_id" = l."id"
   AND c."organization_id" = l."organization_id"
),
latest AS (
  SELECT DISTINCT ON (l."organization_id", l.root_id)
    l."organization_id",
    l.root_id,
    m."accredited_scope"
  FROM lineage AS l
  JOIN "calibration_method" AS m ON m."id" = l."id"
  ORDER BY l."organization_id", l.root_id, m."version" DESC, m."id" DESC
),
org_methods AS (
  SELECT
    "organization_id",
    bool_or(NOT "accredited_scope") AS has_unmarked,
    COALESCE(
      array_agg(root_id ORDER BY root_id) FILTER (WHERE "accredited_scope"),
      '{}'::integer[]
    ) AS marked_roots
  FROM latest
  GROUP BY "organization_id"
)
UPDATE "accredited_scope_line" AS s
SET "method_root_ids" = o.marked_roots
FROM org_methods AS o
WHERE s."organization_id" = o."organization_id"
  AND o.has_unmarked
  AND s."method_root_ids" IS NULL;
--> statement-breakpoint
ALTER TABLE "organization" DROP COLUMN IF EXISTS "scope_enforcement_mode";
--> statement-breakpoint
ALTER TABLE "organization" DROP CONSTRAINT IF EXISTS "organization_accreditation_body_code_known";
--> statement-breakpoint
ALTER TABLE "organization"
  ADD CONSTRAINT "organization_accreditation_body_code_known" CHECK (
    "accreditation_body_code" IS NULL OR "accreditation_body_code" IN (
      'cgcre', 'a2la', 'anab', 'ias', 'nvlap', 'scc', 'ema', 'oaa',
      'ukas', 'dakks', 'cofrac', 'enac', 'accredia', 'belac', 'inab',
      'ipac', 'rva', 'pca', 'aa', 'other'
    )
  );

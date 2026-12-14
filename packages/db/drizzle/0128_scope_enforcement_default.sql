SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "scope_enforcement_mode" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "scope_enforcement_mode" DROP DEFAULT;
--> statement-breakpoint
UPDATE "organization" AS o
SET "scope_enforcement_mode" = NULL
WHERE o."scope_enforcement_mode" = 'warn'
  AND NOT EXISTS (
    SELECT 1
    FROM "accredited_scope_line_audit_log" AS a
    WHERE a."organization_id" = o."id"
      AND a."action" = 'enforcement_mode_change'
  );

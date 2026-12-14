SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "sso_organization_id" text;
--> statement-breakpoint
UPDATE "session" s
SET "sso_organization_id" = p."organization_id"
FROM "sso_provider" p
WHERE s."sso_organization_id" IS NULL
  AND s."active_organization_id" = p."organization_id"
  AND EXISTS (
    SELECT 1 FROM "account" a
    WHERE a."user_id" = s."user_id"
      AND a."provider_id" = p."provider_id"
  );

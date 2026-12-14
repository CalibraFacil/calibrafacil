SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "portal_session" (
  "id" text PRIMARY KEY NOT NULL,
  "expires_at" timestamp NOT NULL,
  "token" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp NOT NULL,
  "ip_address" text,
  "user_agent" text,
  "user_id" text NOT NULL,
  "active_organization_id" text,
  CONSTRAINT "portal_session_token_unique" UNIQUE("token"),
  CONSTRAINT "portal_session_user_id_user_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portal_session_user_id_idx" ON "portal_session" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portal_session_expires_at_idx" ON "portal_session" USING btree ("expires_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "portal_verification" (
  "id" text PRIMARY KEY NOT NULL,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portal_verification_identifier_idx" ON "portal_verification" USING btree ("identifier");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portal_verification_expires_at_idx" ON "portal_verification" USING btree ("expires_at");
--> statement-breakpoint
CREATE TEMPORARY TABLE "portal_session_move" ON COMMIT DROP AS
SELECT s."id"
FROM "session" s
LEFT JOIN LATERAL (
  SELECT e."details" ->> 'surface' AS "surface"
  FROM "platform_event_log" e
  WHERE e."action" = 'auth.session_created'
    AND e."entity_type" = 'auth_session'
    AND e."entity_id" = s."id"
  ORDER BY e."created_at" DESC
  LIMIT 1
) logged ON true
LEFT JOIN "organization" active_org ON active_org."id" = s."active_organization_id"
WHERE CASE
  WHEN logged."surface" IN ('lab', 'portal') THEN logged."surface" = 'portal'
  WHEN active_org."type" IS NOT NULL THEN active_org."type" = 'CLIENT'
  ELSE EXISTS (
      SELECT 1 FROM "member" m
      JOIN "organization" o ON o."id" = m."organization_id"
      WHERE m."user_id" = s."user_id" AND o."type" = 'CLIENT'
    )
    AND NOT EXISTS (
      SELECT 1 FROM "member" m
      JOIN "organization" o ON o."id" = m."organization_id"
      WHERE m."user_id" = s."user_id" AND o."type" = 'LAB'
    )
END;
--> statement-breakpoint
INSERT INTO "portal_session" (
  "id", "expires_at", "token", "created_at", "updated_at",
  "ip_address", "user_agent", "user_id", "active_organization_id"
)
SELECT
  s."id", s."expires_at", s."token", s."created_at", s."updated_at",
  s."ip_address", s."user_agent", s."user_id", s."active_organization_id"
FROM "session" s
JOIN "portal_session_move" moved ON moved."id" = s."id"
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
DELETE FROM "session" s
USING "portal_session_move" moved
WHERE moved."id" = s."id";
--> statement-breakpoint
CREATE TEMPORARY TABLE "portal_verification_route" ON COMMIT DROP AS
SELECT
  v."id",
  EXISTS (
    SELECT 1 FROM "user" u
    JOIN "member" m ON m."user_id" = u."id"
    JOIN "organization" o ON o."id" = m."organization_id"
    WHERE lower(u."email") = lower(v."value"::jsonb ->> 'email') AND o."type" = 'CLIENT'
  ) OR EXISTS (
    SELECT 1 FROM "invitation" i
    JOIN "organization" o ON o."id" = i."organization_id"
    WHERE lower(i."email") = lower(v."value"::jsonb ->> 'email')
      AND i."status" = 'pending' AND o."type" = 'CLIENT'
  ) AS "portal",
  EXISTS (
    SELECT 1 FROM "user" u
    JOIN "member" m ON m."user_id" = u."id"
    JOIN "organization" o ON o."id" = m."organization_id"
    WHERE lower(u."email") = lower(v."value"::jsonb ->> 'email') AND o."type" = 'LAB'
  ) OR EXISTS (
    SELECT 1 FROM "invitation" i
    JOIN "organization" o ON o."id" = i."organization_id"
    WHERE lower(i."email") = lower(v."value"::jsonb ->> 'email')
      AND i."status" = 'pending' AND o."type" = 'LAB'
  ) OR EXISTS (
    SELECT 1 FROM "lab_account_setup_token" t
    WHERE t."email" = lower(v."value"::jsonb ->> 'email')
      AND t."consumed_at" IS NULL
  ) AS "lab"
FROM "verification" v
WHERE v."identifier" LIKE 'magic-link:%'
  AND v."expires_at" > now()
  AND v."value" LIKE '{%';
--> statement-breakpoint
INSERT INTO "portal_verification" ("id", "identifier", "value", "expires_at", "created_at", "updated_at")
SELECT v."id", v."identifier", v."value", v."expires_at", v."created_at", v."updated_at"
FROM "verification" v
JOIN "portal_verification_route" r ON r."id" = v."id"
WHERE r."portal"
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
DELETE FROM "verification" v
USING "portal_verification_route" r
WHERE r."id" = v."id" AND r."portal" AND NOT r."lab";
--> statement-breakpoint
ALTER TABLE "lab_account_setup_token" ADD COLUMN IF NOT EXISTS "enrollment_closed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "lab_account_setup_token" ADD COLUMN IF NOT EXISTS "superseded_at" timestamp;

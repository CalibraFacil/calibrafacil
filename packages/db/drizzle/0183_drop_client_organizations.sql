SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TEMP TABLE "portal_service_user_drop" ON COMMIT DROP AS
SELECT u."id"
  FROM "user" u
 WHERE (u."email" = u."id" || '@calibrafacil.invalid'
        OR (u."id" = 'portal-service' AND u."email" = 'portal-service@calibra.test'))
   AND NOT EXISTS (
     SELECT 1
       FROM "member" m
       JOIN "organization" o ON o."id" = m."organization_id"
      WHERE m."user_id" = u."id"
        AND coalesce(o."type", 'LAB') <> 'CLIENT')
   AND NOT EXISTS (SELECT 1 FROM "portal_user" pu WHERE pu."id" = u."id")
   AND NOT EXISTS (SELECT 1 FROM "account" a WHERE a."user_id" = u."id")
   AND NOT EXISTS (SELECT 1 FROM "passkey" k WHERE k."user_id" = u."id");
--> statement-breakpoint
UPDATE "session" SET "active_organization_id" = NULL
 WHERE "active_organization_id" IN (SELECT "id" FROM "organization" WHERE "type" = 'CLIENT');
--> statement-breakpoint
ALTER TABLE "customer" DROP COLUMN IF EXISTS "auth_organization_id";
--> statement-breakpoint
ALTER TABLE "customer_group" DROP COLUMN IF EXISTS "auth_organization_id";
--> statement-breakpoint
ALTER TABLE "calibration_request" DROP COLUMN IF EXISTS "auth_organization_id";
--> statement-breakpoint
ALTER TABLE "portal_export_job" DROP COLUMN IF EXISTS "auth_organization_id";
--> statement-breakpoint
DELETE FROM "portal_export_job" WHERE "customer_id" IS NULL AND "customer_group_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "portal_export_job" DROP CONSTRAINT IF EXISTS "portal_export_job_one_target";
--> statement-breakpoint
ALTER TABLE "portal_export_job"
  ADD CONSTRAINT "portal_export_job_one_target"
  CHECK (num_nonnulls("customer_id", "customer_group_id") = 1);
--> statement-breakpoint
SET LOCAL calibra.allow_org_purge = 'on';
--> statement-breakpoint
DELETE FROM "organization" WHERE "type" = 'CLIENT';
--> statement-breakpoint
SET LOCAL calibra.allow_org_purge = 'off';
--> statement-breakpoint
DELETE FROM "user" u
 USING "portal_service_user_drop" s
 WHERE u."id" = s."id"
   AND NOT EXISTS (SELECT 1 FROM "member" m WHERE m."user_id" = u."id");
--> statement-breakpoint
DELETE FROM "member" WHERE "role" ~ '(^|,)\s*client_user\s*(,|$)';
--> statement-breakpoint
DELETE FROM "invitation" WHERE "role" ~ '(^|,)\s*client_user\s*(,|$)';
--> statement-breakpoint
CREATE OR REPLACE FUNCTION calibra_organization_delete_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF calibra_org_purge_allowed() THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'organization % (%): a laboratory cannot be hard-deleted',
    OLD.id, OLD.slug
    USING ERRCODE = 'P0001',
          TABLE = TG_TABLE_NAME,
          HINT = 'Soft-delete it (organization.deleted_at); only the records purge job removes the row, after the retention period.';
END
$$;
--> statement-breakpoint
-- BEGIN verbatim: sync_change_log_functions
CREATE OR REPLACE FUNCTION calibra_sync_change_log_append(
  p_organization_id text,
  p_entity_type text,
  p_entity_id integer,
  p_op text,
  p_unit_id integer
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_organization_id IS NULL OR p_entity_id IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO public.sync_change_log (organization_id, entity_type, entity_id, op, unit_id)
  SELECT p_organization_id, p_entity_type, p_entity_id, p_op, p_unit_id
  WHERE EXISTS (SELECT 1 FROM public.organization o WHERE o.id = p_organization_id)
    AND NOT EXISTS (
    SELECT 1 FROM public.sync_change_log existing
    WHERE existing.organization_id = p_organization_id
      AND existing.xid = pg_current_xact_id()
      AND existing.entity_type = p_entity_type
      AND existing.entity_id = p_entity_id
      AND existing.op = p_op
      AND existing.unit_id IS NOT DISTINCT FROM p_unit_id
  );
END
$$;

CREATE OR REPLACE FUNCTION calibra_sync_change_log()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_entity text := TG_ARGV[0];
  v_old_org text;
  v_new_org text;
  v_old_unit integer;
  v_new_unit integer;
  v_old_id integer;
  v_new_id integer;
  v_old_visible boolean := true;
  v_new_visible boolean := true;
BEGIN
  IF TG_TABLE_NAME = 'asset_type' THEN
    IF TG_OP = 'DELETE' THEN
      v_new_id := OLD.id;
    ELSE
      v_new_id := NEW.id;
    END IF;
    INSERT INTO public.sync_change_log (organization_id, entity_type, entity_id, op, unit_id)
    SELECT o.id, v_entity, v_new_id, CASE WHEN TG_OP = 'DELETE' THEN 'delete' ELSE 'upsert' END, NULL
    FROM public.organization o
    WHERE NOT EXISTS (
      SELECT 1 FROM public.sync_change_log existing
      WHERE existing.organization_id = o.id
        AND existing.xid = pg_current_xact_id()
        AND existing.entity_type = v_entity
        AND existing.entity_id = v_new_id
        AND existing.op = CASE WHEN TG_OP = 'DELETE' THEN 'delete' ELSE 'upsert' END
    );
    RETURN NULL;
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    CASE TG_TABLE_NAME
      WHEN 'customer' THEN
        v_old_org := OLD.lab_organization_id; v_old_id := OLD.id;
      WHEN 'asset' THEN
        v_old_org := OLD.lab_organization_id; v_old_unit := OLD.unit_id; v_old_id := OLD.id;
      WHEN 'calibration_method' THEN
        v_old_org := OLD.organization_id; v_old_id := OLD.id;
        v_old_visible := OLD.status = 'PUBLISHED';
      WHEN 'mass_composition_profile' THEN
        v_old_org := OLD.organization_id; v_old_id := OLD.id;
      WHEN 'reference_standard_certificate_document' THEN
        v_old_org := OLD.organization_id; v_old_unit := OLD.unit_id; v_old_id := OLD.standard_id;
      ELSE
        v_old_org := OLD.organization_id; v_old_unit := OLD.unit_id; v_old_id := OLD.id;
    END CASE;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    CASE TG_TABLE_NAME
      WHEN 'customer' THEN
        v_new_org := NEW.lab_organization_id; v_new_id := NEW.id;
      WHEN 'asset' THEN
        v_new_org := NEW.lab_organization_id; v_new_unit := NEW.unit_id; v_new_id := NEW.id;
      WHEN 'calibration_method' THEN
        v_new_org := NEW.organization_id; v_new_id := NEW.id;
        v_new_visible := NEW.status = 'PUBLISHED';
      WHEN 'mass_composition_profile' THEN
        v_new_org := NEW.organization_id; v_new_id := NEW.id;
      WHEN 'reference_standard_certificate_document' THEN
        v_new_org := NEW.organization_id; v_new_unit := NEW.unit_id; v_new_id := NEW.standard_id;
      ELSE
        v_new_org := NEW.organization_id; v_new_unit := NEW.unit_id; v_new_id := NEW.id;
    END CASE;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF TG_TABLE_NAME = 'reference_standard_certificate_document' THEN
      PERFORM calibra_sync_change_log_append(v_old_org, v_entity, v_old_id, 'upsert', v_old_unit);
    ELSIF v_old_visible THEN
      PERFORM calibra_sync_change_log_append(v_old_org, v_entity, v_old_id, 'delete', v_old_unit);
    END IF;
    RETURN NULL;
  END IF;

  IF v_new_visible THEN
    PERFORM calibra_sync_change_log_append(v_new_org, v_entity, v_new_id, 'upsert', v_new_unit);
  END IF;
  IF TG_OP = 'UPDATE'
     AND v_old_visible
     AND (v_old_org IS DISTINCT FROM v_new_org
          OR v_old_unit IS DISTINCT FROM v_new_unit
          OR v_old_id IS DISTINCT FROM v_new_id
          OR NOT v_new_visible) THEN
    PERFORM calibra_sync_change_log_append(v_old_org, v_entity, v_old_id, 'delete', v_old_unit);
  END IF;
  RETURN NULL;
END
$$;
-- END verbatim: sync_change_log_functions
--> statement-breakpoint
ALTER TABLE "organization" DROP COLUMN IF EXISTS "type";
--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT IF EXISTS "member_role_known";
--> statement-breakpoint
ALTER TABLE "member"
  ADD CONSTRAINT "member_role_known"
  CHECK ("role" ~ '^(owner|admin|technician|operator|member)(,(owner|admin|technician|operator|member))*$');
--> statement-breakpoint
ALTER TABLE "invitation" DROP CONSTRAINT IF EXISTS "invitation_role_known";
--> statement-breakpoint
ALTER TABLE "invitation"
  ADD CONSTRAINT "invitation_role_known"
  CHECK ("role" IS NULL OR "role" ~ '^(owner|admin|technician|operator|member)(,(owner|admin|technician|operator|member))*$');

import { type OrgSession } from "../pdf-render.js";
import {
  LAB_TODAY_OF_SWEPT_LAB_SQL as TODAY,
  LAB_ZONE_OF_SWEPT_LAB_SQL,
} from "./shared.js";
import {
  type AccreditationExpiringRow,
  type AccreditedScopeLineExpiringRow,
  type CompetenceExpiredRow,
  type CompetenceExpiringRow,
  type SigningCertificateExpiringRow,
  type VisitDueRow,
} from "./types.js";

export async function checkCompetencesExpiring(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<CompetenceExpiringRow[]> {
  const result = await lab.query<CompetenceExpiringRow>(
    `
    SELECT
      pc.id,
      pc.user_id,
      u.name as user_name,
      pc.scope_description,
      pc.organization_id,
      pc.expires_at,
      (pc.expires_at - ${TODAY})::int as days_until_expiry
    FROM personnel_competence pc
    JOIN "user" u ON pc.user_id = u.id
    WHERE pc.status = 'ACTIVE'
      AND pc.deleted_at IS NULL
      AND pc.expires_at IS NOT NULL
      AND pc.expires_at BETWEEN ${TODAY} AND ${TODAY} + 30
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'competence'
          AND sn.entity_id = pc.id
          AND sn.type = 'COMPETENCE_EXPIRING'
          AND sn.lead_time_days = 30
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '7 days'
      )
      AND pc.organization_id = $3
    ORDER BY pc.expires_at ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkCompetencesExpired(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<CompetenceExpiredRow[]> {
  const result = await lab.query<CompetenceExpiredRow>(
    `
    SELECT
      pc.id,
      pc.user_id,
      u.name as user_name,
      pc.scope_description,
      pc.organization_id,
      pc.expires_at,
      (${TODAY} - pc.expires_at)::int as days_expired
    FROM personnel_competence pc
    JOIN "user" u ON pc.user_id = u.id
    WHERE pc.status = 'ACTIVE'
      AND pc.deleted_at IS NULL
      AND pc.expires_at IS NOT NULL
      AND pc.expires_at < ${TODAY}
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'competence'
          AND sn.entity_id = pc.id
          AND sn.type = 'COMPETENCE_EXPIRED'
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '7 days'
      )
      AND pc.organization_id = $3
    ORDER BY pc.expires_at ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

const VISIT_DAY = `(v.scheduled_at AT TIME ZONE ${LAB_ZONE_OF_SWEPT_LAB_SQL})::date`;

export async function checkVisitsDueSoon(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<VisitDueRow[]> {
  const result = await lab.query<VisitDueRow>(
    `
    SELECT
      v.id,
      v.organization_id,
      v.scheduled_at,
      (${VISIT_DAY} - ${TODAY})::int as days_until_visit
    FROM calibration_visit v
    WHERE v.status = 'CONFIRMED'
      AND v.scheduled_at IS NOT NULL
      AND ${VISIT_DAY} BETWEEN ${TODAY} AND ${TODAY} + 3
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'visit'
          AND sn.entity_id = v.id
          AND sn.type = 'VISIT_REMINDER'
          AND sn.lead_time_days = 3
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '3 days'
      )
      AND v.organization_id = $3
    ORDER BY v.scheduled_at ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkSigningCertificatesExpiring(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<SigningCertificateExpiringRow[]> {
  const result = await lab.query<SigningCertificateExpiringRow>(
    `
    SELECT
      c.id,
      c.organization_id,
      c.unit_id,
      c.valid_until,
      COALESCE(
        ARRAY(
          SELECT sn.lead_time_days
          FROM scheduled_notification sn
          WHERE sn.type = 'SIGNING_CERTIFICATE_EXPIRING'
            AND sn.entity_type = 'signing_certificate'
            AND sn.entity_id = c.id
            AND sn.organization_id = c.organization_id
            AND sn.sent_at IS NOT NULL
        ),
        ARRAY[]::int[]
      ) AS alerted_lead_days
    FROM organization_signing_certificate c
    WHERE c.is_active = true
      AND c.revoked_at IS NULL
      AND c.valid_until > NOW()
      AND c.valid_until <= NOW() + INTERVAL '30 days'
      AND c.organization_id = $3
    ORDER BY c.valid_until ASC, c.id ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkAccreditationsExpiring(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<AccreditationExpiringRow[]> {
  const result = await lab.query<AccreditationExpiringRow>(
    `
    SELECT
      o.id as organization_id,
      o.time_zone,
      primary_accreditation.valid_until as valid_until,
      COALESCE(
        ARRAY(
          SELECT sn.lead_time_days
          FROM scheduled_notification sn
          WHERE sn.type = 'ACCREDITATION_EXPIRING'
            AND sn.entity_type = 'organization_accreditation'
            AND sn.organization_id = o.id
            AND sn.sent_at IS NOT NULL
            -- Only windows alerted for THIS expiry: a renewed vigência
            -- (new valid_until) re-arms all windows instead of staying
            -- suppressed forever by the previous cycle's rows.
            AND (
              sn.scheduled_for = primary_accreditation.valid_until
              -- Rows recorded before migration 0116 hold the old instant
              -- (23:59:59.999 in Sao Paulo): match them by the day it named.
              OR (
                sn.scheduled_for <> date_trunc('day', sn.scheduled_for)
                AND (sn.scheduled_for AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date
                  = primary_accreditation.valid_until
              )
            )
        ),
        ARRAY[]::int[]
      ) AS alerted_lead_days
    FROM organization o
    JOIN LATERAL (
      SELECT la.active, la.valid_until
      FROM laboratory_accreditation la
      WHERE la.organization_id = o.id
      ORDER BY la.active DESC, la.position ASC, la.id ASC
      LIMIT 1
    ) primary_accreditation ON true
    WHERE primary_accreditation.active = true
      AND primary_accreditation.valid_until IS NOT NULL
      -- Valid through its last day, inclusive (a calendar date).
      AND primary_accreditation.valid_until >= ${TODAY}
      AND primary_accreditation.valid_until <= ${TODAY} + 30
      AND o.id = $3
    ORDER BY primary_accreditation.valid_until ASC, o.id ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkAccreditedScopeLinesExpiring(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<AccreditedScopeLineExpiringRow[]> {
  const result = await lab.query<AccreditedScopeLineExpiringRow>(
    `
    SELECT
      l.id,
      l.organization_id,
      l.valid_until,
      COALESCE(
        ARRAY(
          SELECT sn.lead_time_days
          FROM scheduled_notification sn
          WHERE sn.type = 'ACCREDITED_SCOPE_LINE_EXPIRING'
            AND sn.entity_type = 'accredited_scope_line'
            AND sn.entity_id = l.id
            AND sn.organization_id = l.organization_id
            AND sn.sent_at IS NOT NULL
            -- Only windows alerted for THIS expiry: renewing the line's
            -- vigência in place (same id, new valid_until) re-arms all
            -- windows instead of staying suppressed by the previous cycle.
            AND sn.scheduled_for = l.valid_until
        ),
        ARRAY[]::int[]
      ) AS alerted_lead_days
    FROM accredited_scope_line l
    WHERE l.valid_until IS NOT NULL
      AND l.valid_until > NOW()
      AND l.valid_until <= NOW() + INTERVAL '30 days'
      AND l.organization_id = $3
    ORDER BY l.valid_until ASC, l.id ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

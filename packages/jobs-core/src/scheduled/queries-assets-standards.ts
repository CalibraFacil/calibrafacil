import { type OrgSession } from "../pdf-render.js";
import { LAB_TODAY_OF_SWEPT_LAB_SQL as TODAY } from "./shared.js";
import {
  type AssetDueRow,
  type AssetLegalVerificationDueRow,
  type OverdueJobRow,
  type PtPlanDueRow,
  type StandardExpiredRow,
  type StandardExpiringRow,
} from "./types.js";

export async function checkAssetsDueForRecalibration(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<AssetDueRow[]> {
  const result = await lab.query<AssetDueRow>(
    `
    SELECT
      a.id,
      a.name,
      a.tag,
      a.customer_id,
      c.name as customer_name,
      ou.organization_id,
      a.next_calibration_date,
      (a.next_calibration_date - ${TODAY})::int as days_until_due
    FROM asset a
    JOIN customer c ON a.customer_id = c.id
    JOIN organization_unit ou ON a.unit_id = ou.id
    WHERE a.status = 'ACTIVE'
      AND a.next_calibration_date IS NOT NULL
      AND a.next_calibration_date BETWEEN ${TODAY} AND ${TODAY} + 7
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'asset'
          AND sn.entity_id = a.id
          AND sn.type = 'ASSET_DUE_FOR_RECALIBRATION'
          AND sn.lead_time_days = 7
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '7 days'
      )
      AND ou.organization_id = $3
    ORDER BY a.next_calibration_date ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkAssetsDueForLegalVerification(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<AssetLegalVerificationDueRow[]> {
  const result = await lab.query<AssetLegalVerificationDueRow>(
    `
    SELECT
      a.id,
      a.name,
      a.tag,
      a.customer_id,
      c.name as customer_name,
      ou.organization_id,
      a.next_legal_verification_date,
      (a.next_legal_verification_date - ${TODAY})::int as days_until_due
    FROM asset a
    JOIN customer c ON a.customer_id = c.id
    JOIN organization_unit ou ON a.unit_id = ou.id
    WHERE a.status = 'ACTIVE'
      AND a.metrology_regime = 'LEGAL'
      AND a.next_legal_verification_date IS NOT NULL
      AND a.next_legal_verification_date BETWEEN ${TODAY} AND ${TODAY} + 30
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'asset'
          AND sn.entity_id = a.id
          AND sn.type = 'ASSET_DUE_FOR_LEGAL_VERIFICATION'
          AND sn.lead_time_days = 30
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '7 days'
      )
      AND ou.organization_id = $3
    ORDER BY a.next_legal_verification_date ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkStandardsExpiring(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<StandardExpiringRow[]> {
  const result = await lab.query<StandardExpiringRow>(
    `
    SELECT
      rs.id,
      rs.name,
      rs.serial_number,
      rs.organization_id,
      rs.next_calibration_date,
      (rs.next_calibration_date - ${TODAY})::int as days_until_expiry
    FROM reference_standard rs
    WHERE rs.status = 'ACTIVE'
      AND rs.next_calibration_date IS NOT NULL
      AND rs.next_calibration_date BETWEEN ${TODAY} AND ${TODAY} + 30
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'standard'
          AND sn.entity_id = rs.id
          AND sn.type = 'STANDARD_EXPIRING'
          AND sn.lead_time_days = 30
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '7 days'
      )
      AND rs.organization_id = $3
    ORDER BY rs.next_calibration_date ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkPtPlanDue(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<PtPlanDueRow[]> {
  const result = await lab.query<PtPlanDueRow>(
    `
    SELECT
      pp.id,
      pp.scope_part,
      pp.organization_id,
      pp.next_due_at
    FROM pt_plan_item pp
    WHERE pp.next_due_at IS NOT NULL
      AND pp.next_due_at <= ${TODAY} + 90
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'pt_plan_item'
          AND sn.entity_id = pp.id
          AND sn.type = 'PT_PLAN_DUE'
          AND sn.lead_time_days = 90
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '30 days'
      )
      AND pp.organization_id = $3
    ORDER BY pp.next_due_at ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkStandardsExpired(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<StandardExpiredRow[]> {
  const result = await lab.query<StandardExpiredRow>(
    `
    SELECT
      rs.id,
      rs.name,
      rs.serial_number,
      rs.organization_id,
      rs.next_calibration_date,
      (${TODAY} - rs.next_calibration_date)::int as days_expired
    FROM reference_standard rs
    WHERE rs.status = 'ACTIVE'
      AND rs.next_calibration_date IS NOT NULL
      AND rs.next_calibration_date < ${TODAY}
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'standard'
          AND sn.entity_id = rs.id
          AND sn.type = 'STANDARD_EXPIRED'
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '7 days'
      )
      AND rs.organization_id = $3
    ORDER BY rs.next_calibration_date ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

export async function checkOverdueJobs(
  lab: OrgSession,
  offset = 0,
  batchSize = 100,
): Promise<OverdueJobRow[]> {
  const result = await lab.query<OverdueJobRow>(
    `
    SELECT
      cj.id,
      cj.job_id,
      cj.organization_id,
      cj.technician_id,
      cj.created_by,
      cj.due_date,
      (${TODAY} - cj.due_date)::int as days_overdue
    FROM calibration_job cj
    WHERE cj.status IN ('DRAFT', 'IN_PROGRESS', 'REVIEW')
      AND cj.due_date IS NOT NULL
      AND cj.due_date < ${TODAY}
      AND NOT EXISTS (
        SELECT 1 FROM scheduled_notification sn
        WHERE sn.entity_type = 'job'
          AND sn.entity_id = cj.id
          AND sn.type = 'JOB_OVERDUE'
          AND sn.lead_time_days = 0
          AND sn.sent_at IS NOT NULL
          AND sn.sent_at > CURRENT_DATE - INTERVAL '1 day'
      )
      AND cj.organization_id = $3
    ORDER BY cj.due_date ASC
    LIMIT $1 OFFSET $2
    `,
    [batchSize, offset, lab.organizationId],
  );

  return result.rows;
}

import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared/calendar-date";
import { type OrgSession } from "../pdf-render.js";

/**
 * Record that a scheduled notification was sent
 */
export async function recordScheduledNotification(
  lab: OrgSession,
  params: {
    organizationId: string;
    type: string;
    entityType: string;
    entityId: number;
    scheduledFor: Date;
    leadTimeDays: number;
  },
): Promise<void> {
  await lab.query(
    `
    INSERT INTO scheduled_notification (
      organization_id,
      type,
      entity_type,
      entity_id,
      scheduled_for,
      lead_time_days,
      sent_at
    ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
    ON CONFLICT (organization_id, type, entity_type, entity_id, lead_time_days)
    DO UPDATE SET sent_at = NOW(), scheduled_for = EXCLUDED.scheduled_for
    `,
    [
      params.organizationId,
      params.type,
      params.entityType,
      params.entityId,
      params.scheduledFor,
      params.leadTimeDays,
    ],
  );
}

export const BATCH_SIZE = 100;

export const LAB_ZONE_OF_SWEPT_LAB_SQL = `COALESCE((SELECT swept_lab.time_zone FROM organization swept_lab WHERE swept_lab.id = $3), '${DEFAULT_LAB_TIME_ZONE}')`;

export const LAB_TODAY_OF_SWEPT_LAB_SQL = `(now() AT TIME ZONE ${LAB_ZONE_OF_SWEPT_LAB_SQL})::date`;

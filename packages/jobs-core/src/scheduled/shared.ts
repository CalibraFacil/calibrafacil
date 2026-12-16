import { db } from "@calibra-facil/db";
import { forOrg } from "@calibra-facil/db/for-org";
import { scheduledNotification } from "@calibra-facil/db/schema";
import {
  deliverStagedNotifications,
  stageNotifications,
  type SendNotificationOptions,
  type StagedNotification,
} from "@calibra-facil/notifications";
import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared/calendar-date";
import { sql } from "drizzle-orm";
import { type OrgSession } from "../pdf-render.js";
import { log } from "../log";

const BATCH_SIZE = 100;

type ScheduledNotificationRow = typeof scheduledNotification.$inferInsert;

type ReminderSchedule = Pick<
  ScheduledNotificationRow,
  "type" | "entityType" | "entityId" | "scheduledFor" | "leadTimeDays"
>;

export type Reminder = {
  label: string;
  notifications: () => Promise<SendNotificationOptions[]>;
  schedule: ReminderSchedule;
};

type ReminderBatchResult = { sent: number; failed: number };

type PlannedReminder = {
  notifications: SendNotificationOptions[];
  schedule: ReminderSchedule;
};

async function recordReminders(
  lab: OrgSession,
  planned: readonly PlannedReminder[],
): Promise<ReminderBatchResult> {
  let staged: StagedNotification[];
  try {
    staged = await forOrg(db, lab.organizationId).transaction(async (o) => {
      const notifications = await stageNotifications(
        o,
        planned.flatMap((item) => item.notifications),
      );
      await o
        .insert(scheduledNotification)
        .values(
          planned.map((item) => ({
            ...item.schedule,
            organizationId: lab.organizationId,
            sentAt: sql`now()`,
          })),
        )
        .onConflictDoUpdate({
          target: [
            scheduledNotification.organizationId,
            scheduledNotification.type,
            scheduledNotification.entityType,
            scheduledNotification.entityId,
            scheduledNotification.leadTimeDays,
          ],
          set: {
            sentAt: sql`now()`,
            scheduledFor: sql`excluded.scheduled_for`,
          },
        });
      return notifications;
    });
  } catch (error) {
    if (planned.length > 1) {
      log.warn(
        `[Scheduled] Recording ${planned.length} reminders together failed for ${lab.organizationId}; recording them one by one`,
        { error },
      );
      const total: ReminderBatchResult = { sent: 0, failed: 0 };
      for (const item of planned) {
        const one = await recordReminders(lab, [item]);
        total.sent += one.sent;
        total.failed += one.failed;
      }
      return total;
    }
    log.error(
      `[Scheduled] Error recording ${planned[0]?.schedule.type} for ${planned[0]?.schedule.entityType} ${planned[0]?.schedule.entityId}:`,
      { error },
    );
    return { sent: 0, failed: planned.length };
  }

  try {
    await deliverStagedNotifications(staged);
  } catch (error) {
    log.error(
      `[Scheduled] Error e-mailing reminders recorded for ${lab.organizationId}:`,
      { error },
    );
  }
  return { sent: planned.length, failed: 0 };
}

async function sendReminderBatch(
  lab: OrgSession,
  reminders: readonly Reminder[],
): Promise<ReminderBatchResult> {
  const planned: PlannedReminder[] = [];
  let failed = 0;
  for (const reminder of reminders) {
    try {
      planned.push({
        notifications: await reminder.notifications(),
        schedule: reminder.schedule,
      });
    } catch (error) {
      failed += 1;
      log.error(`[Scheduled] Error processing ${reminder.label}:`, { error });
    }
  }
  if (planned.length === 0) return { sent: 0, failed };
  const recorded = await recordReminders(lab, planned);
  return { sent: recorded.sent, failed: failed + recorded.failed };
}

export async function sweepReminderPages<Row>(
  lab: OrgSession,
  options: {
    noun: string;
    page: (offset: number, size: number) => Promise<Row[]>;
    reminder: (row: Row, now: Date) => Reminder | null;
    advance: "failures" | "page";
  },
): Promise<number> {
  let sent = 0;
  let offset = 0;
  let page: Row[];
  do {
    page = await options.page(offset, BATCH_SIZE);
    if (page.length > 0) {
      console.log(
        `[Scheduled] Processing ${page.length} ${options.noun} (offset ${offset})`,
      );
    }
    const now = new Date();
    const reminders = page.flatMap((row) => {
      const reminder = options.reminder(row, now);
      return reminder === null ? [] : [reminder];
    });
    const result = await sendReminderBatch(lab, reminders);
    sent += result.sent;
    offset += options.advance === "page" ? page.length : result.failed;
  } while (page.length === BATCH_SIZE);
  return sent;
}

export const LAB_ZONE_OF_SWEPT_LAB_SQL = `COALESCE((SELECT swept_lab.time_zone FROM organization swept_lab WHERE swept_lab.id = $3), '${DEFAULT_LAB_TIME_ZONE}')`;

export const LAB_TODAY_OF_SWEPT_LAB_SQL = `(now() AT TIME ZONE ${LAB_ZONE_OF_SWEPT_LAB_SQL})::date`;

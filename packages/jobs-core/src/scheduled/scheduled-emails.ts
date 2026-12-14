import { sendPortalDueDigests } from "@calibra-facil/notifications";
import {
  getLabClock,
  labCalendarDayKey,
  resolveLabTimeZone,
} from "@calibra-facil/shared/calendar-date";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { type OrgSession, withOrgSession } from "../pdf-render.js";
import { log } from "../log";
import {
  listLaboratories,
  processComplianceRemindersForLab,
} from "./process-notifications.js";
import { type ScheduledEnv } from "./types.js";

export const SCHEDULED_EMAIL_RECIPES = [
  { recipe: "compliance-reminders", localHour: 5 },
  { recipe: "portal-digest", localHour: 6 },
] as const;

export type ScheduledEmailRecipe =
  (typeof SCHEDULED_EMAIL_RECIPES)[number]["recipe"];

const SCHEDULED_EMAIL_CLAIM_SECONDS = 50 * 60;

type ScheduledEmailRun = {
  organizationId: string;
  recipe: string;
  localDay: string;
  timeZone: string;
  outcome: "completed" | "failed";
  error?: string;
};

export type ScheduledEmailsResult = {
  laboratories: number;
  due: number;
  runs: ScheduledEmailRun[];
  failures: number;
};

type RecipeContext = {
  now: Date;
  timeZone: string;
  localDay: string;
};

type RecipeRunner = (
  lab: OrgSession,
  context: RecipeContext,
) => Promise<unknown>;

const RECIPE_RUNNERS: Record<ScheduledEmailRecipe, RecipeRunner> = {
  "compliance-reminders": (lab) => processComplianceRemindersForLab(lab),
  "portal-digest": (lab, { now }) =>
    sendPortalDueDigests(now, { labOrganizationId: lab.organizationId }),
};

export function dueScheduledEmails<Recipe extends string>(
  now: Date,
  timeZone: string,
  recipes: ReadonlyArray<{ recipe: Recipe; localHour: number }>,
): Array<{ recipe: Recipe; localDay: string }> {
  const { hour } = getLabClock(now, timeZone);
  const localDay = labCalendarDayKey(now, timeZone);
  return recipes
    .filter((entry) => hour >= entry.localHour)
    .map((entry) => ({ recipe: entry.recipe, localDay }));
}

const CLAIM_SQL = `
  INSERT INTO scheduled_email_run
    (organization_id, recipe, local_day, time_zone, claimed_at, claimed_until)
  VALUES ($1, $2, $3::date, $4, now(), now() + ($5::int * interval '1 second'))
  ON CONFLICT (organization_id, recipe, local_day) DO UPDATE
    SET claimed_at = now(),
        claimed_until = EXCLUDED.claimed_until,
        time_zone = EXCLUDED.time_zone,
        attempts = scheduled_email_run.attempts + 1
    WHERE scheduled_email_run.completed_at IS NULL
      AND (scheduled_email_run.claimed_until IS NULL
           OR scheduled_email_run.claimed_until < now())
  RETURNING attempts`;

const COMPLETE_SQL = `
  UPDATE scheduled_email_run
     SET completed_at = now(), claimed_until = NULL, last_error = NULL
   WHERE organization_id = $1 AND recipe = $2 AND local_day = $3::date`;

const RELEASE_SQL = `
  UPDATE scheduled_email_run
     SET claimed_until = NULL, last_error = $4
   WHERE organization_id = $1 AND recipe = $2 AND local_day = $3::date`;

async function claimScheduledEmail(
  lab: OrgSession,
  recipe: string,
  localDay: string,
  timeZone: string,
): Promise<boolean> {
  const claimed = await lab.query(CLAIM_SQL, [
    lab.organizationId,
    recipe,
    localDay,
    timeZone,
    SCHEDULED_EMAIL_CLAIM_SECONDS,
  ]);
  return (claimed.rowCount ?? 0) > 0;
}

export async function processScheduledEmails(
  env: ScheduledEnv,
  options: {
    now?: Date;
    runners?: Partial<Record<ScheduledEmailRecipe, RecipeRunner>>;
  } = {},
): Promise<ScheduledEmailsResult> {
  const now = options.now ?? new Date();
  const runners = { ...RECIPE_RUNNERS, ...options.runners };
  const laboratories = await listLaboratories(env);
  const result: ScheduledEmailsResult = {
    laboratories: laboratories.length,
    due: 0,
    runs: [],
    failures: 0,
  };

  for (const laboratory of laboratories) {
    const timeZone = resolveLabTimeZone(laboratory.timeZone);
    const due = dueScheduledEmails(now, timeZone, SCHEDULED_EMAIL_RECIPES);
    if (due.length === 0) continue;
    result.due += due.length;

    try {
      await withOrgSession(env, laboratory.id, async (lab) => {
        for (const { recipe, localDay } of due) {
          if (!(await claimScheduledEmail(lab, recipe, localDay, timeZone))) {
            continue;
          }
          const keys = [lab.organizationId, recipe, localDay];
          try {
            await runners[recipe](lab, { now, timeZone, localDay });
            await lab.query(COMPLETE_SQL, keys);
            result.runs.push({
              organizationId: lab.organizationId,
              recipe,
              localDay,
              timeZone,
              outcome: "completed",
            });
          } catch (error) {
            const message = errorMessage(error);
            log.error(
              `[ScheduledEmails] ${recipe} failed for laboratory ${lab.organizationId}:`,
              { error },
            );
            await lab.query(RELEASE_SQL, [...keys, message]);
            result.failures += 1;
            result.runs.push({
              organizationId: lab.organizationId,
              recipe,
              localDay,
              timeZone,
              outcome: "failed",
              error: message,
            });
          }
        }
      });
    } catch (error) {
      log.error(
        `[ScheduledEmails] Error sweeping laboratory ${laboratory.id}:`,
        { error },
      );
      result.failures += 1;
    }
  }

  return result;
}

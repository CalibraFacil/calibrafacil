import { type ScheduledEnv } from "./types.js";
import {
  type OrgSession,
  withOrgSession,
  withSystemDbClient,
} from "../pdf-render.js";
import {
  processAssetsDueForLegalVerification,
  processAssetsDueForRecalibration,
  processOverdueJobs,
  processStandardsExpired,
  processStandardsExpiring,
} from "./steps-assets-standards.js";
import {
  processAccreditationsExpiring,
  processAccreditedScopeLinesExpiring,
  processCompetencesExpired,
  processCompetencesExpiring,
  processPtPlanDue,
  processSigningCertificatesExpiring,
  processVisitReminders,
} from "./steps-people-certificates.js";
import { log } from "../log";

const COMPLIANCE_TOTAL_KEYS = [
  "assetsProcessed",
  "legalVerificationsProcessed",
  "standardsProcessed",
  "standardsExpiredProcessed",
  "jobsProcessed",
  "competencesExpiringProcessed",
  "competencesExpiredProcessed",
  "visitsProcessed",
  "signingCertsProcessed",
  "accreditationsProcessed",
  "scopeLinesProcessed",
  "ptPlanItemsProcessed",
] as const;

export type ComplianceReminderTotals = Record<
  (typeof COMPLIANCE_TOTAL_KEYS)[number],
  number
>;

export type Laboratory = { id: string; timeZone: string | null };

export function listLaboratories(env: ScheduledEnv): Promise<Laboratory[]> {
  return withSystemDbClient(env, async (client) => {
    const result = await client.query<{ id: string; time_zone: string | null }>(
      "select id, time_zone from organization where coalesce(type, 'LAB') = 'LAB' order by id",
    );
    return result.rows.map((row) => ({ id: row.id, timeZone: row.time_zone }));
  });
}

export async function processComplianceRemindersForLab(
  lab: OrgSession,
): Promise<ComplianceReminderTotals> {
  return {
    assetsProcessed: await processAssetsDueForRecalibration(lab),
    legalVerificationsProcessed:
      await processAssetsDueForLegalVerification(lab),
    standardsProcessed: await processStandardsExpiring(lab),
    standardsExpiredProcessed: await processStandardsExpired(lab),
    jobsProcessed: await processOverdueJobs(lab),
    competencesExpiringProcessed: await processCompetencesExpiring(lab),
    competencesExpiredProcessed: await processCompetencesExpired(lab),
    visitsProcessed: await processVisitReminders(lab),
    signingCertsProcessed: await processSigningCertificatesExpiring(lab),
    accreditationsProcessed: await processAccreditationsExpiring(lab),
    scopeLinesProcessed: await processAccreditedScopeLinesExpiring(lab),
    ptPlanItemsProcessed: await processPtPlanDue(lab),
  };
}

function emptyTotals(): ComplianceReminderTotals {
  return {
    assetsProcessed: 0,
    legalVerificationsProcessed: 0,
    standardsProcessed: 0,
    standardsExpiredProcessed: 0,
    jobsProcessed: 0,
    competencesExpiringProcessed: 0,
    competencesExpiredProcessed: 0,
    visitsProcessed: 0,
    signingCertsProcessed: 0,
    accreditationsProcessed: 0,
    scopeLinesProcessed: 0,
    ptPlanItemsProcessed: 0,
  };
}

export async function processScheduledNotifications(
  env: ScheduledEnv,
): Promise<ComplianceReminderTotals> {
  const totals = emptyTotals();
  const laboratories = await listLaboratories(env);

  let firstFailure: { error: unknown } | null = null;
  for (const { id: organizationId } of laboratories) {
    try {
      const lab = await withOrgSession(
        env,
        organizationId,
        processComplianceRemindersForLab,
      );
      for (const key of COMPLIANCE_TOTAL_KEYS) totals[key] += lab[key];
    } catch (error) {
      log.error(`[Scheduled] Error sweeping laboratory ${organizationId}:`, {
        error,
      });
      firstFailure ??= { error };
    }
  }
  if (firstFailure) throw firstFailure.error;

  return totals;
}

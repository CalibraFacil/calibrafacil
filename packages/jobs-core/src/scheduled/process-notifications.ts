import { type ScheduledEnv } from "./types.js";
import { withOrgSession, withSystemDbClient } from "../pdf-render.js";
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

export async function processScheduledNotifications(
  env: ScheduledEnv,
): Promise<{
  assetsProcessed: number;
  legalVerificationsProcessed: number;
  standardsProcessed: number;
  standardsExpiredProcessed: number;
  jobsProcessed: number;
  competencesExpiringProcessed: number;
  competencesExpiredProcessed: number;
  visitsProcessed: number;
  signingCertsProcessed: number;
  accreditationsProcessed: number;
  scopeLinesProcessed: number;
  ptPlanItemsProcessed: number;
}> {
  const totals = {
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

  const laboratories = await withSystemDbClient(env, async (client) => {
    const result = await client.query<{ id: string }>(
      "select id from organization where coalesce(type, 'LAB') = 'LAB' order by id",
    );
    return result.rows.map((row) => row.id);
  });

  let firstFailure: { error: unknown } | null = null;
  for (const organizationId of laboratories) {
    try {
      await withOrgSession(env, organizationId, async (lab) => {
        totals.assetsProcessed += await processAssetsDueForRecalibration(lab);
        totals.legalVerificationsProcessed +=
          await processAssetsDueForLegalVerification(lab);
        totals.standardsProcessed += await processStandardsExpiring(lab);
        totals.standardsExpiredProcessed += await processStandardsExpired(lab);
        totals.jobsProcessed += await processOverdueJobs(lab);
        totals.competencesExpiringProcessed +=
          await processCompetencesExpiring(lab);
        totals.competencesExpiredProcessed +=
          await processCompetencesExpired(lab);
        totals.visitsProcessed += await processVisitReminders(lab);
        totals.signingCertsProcessed +=
          await processSigningCertificatesExpiring(lab);
        totals.accreditationsProcessed +=
          await processAccreditationsExpiring(lab);
        totals.scopeLinesProcessed +=
          await processAccreditedScopeLinesExpiring(lab);
        totals.ptPlanItemsProcessed += await processPtPlanDue(lab);
      });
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

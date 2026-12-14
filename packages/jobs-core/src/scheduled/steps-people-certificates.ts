import { type OrgSession } from "../pdf-render.js";
import { labToday, resolveLabTimeZone } from "@calibra-facil/shared";
import {
  decideSigningCertificateExpiryAlert,
  SIGNING_CERTIFICATE_EXPIRY_LEAD_DAYS,
  notify,
} from "@calibra-facil/notifications";
import {
  type AccreditationExpiringRow,
  type AccreditedScopeLineExpiringRow,
  type CompetenceExpiredRow,
  type CompetenceExpiringRow,
  type PtPlanDueRow,
  type SigningCertificateExpiringRow,
  type VisitDueRow,
} from "./types.js";
import {
  checkAccreditationsExpiring,
  checkAccreditedScopeLinesExpiring,
  checkCompetencesExpired,
  checkCompetencesExpiring,
  checkSigningCertificatesExpiring,
  checkVisitsDueSoon,
} from "./queries-people-certificates.js";
import { BATCH_SIZE, recordScheduledNotification } from "./shared.js";
import { checkPtPlanDue } from "./queries-assets-standards.js";
import { log } from "../log";

export async function processCompetencesExpiring(
  lab: OrgSession,
): Promise<number> {
  let competencesExpiringProcessed = 0;

  let compExpiringOffset = 0;
  let compExpiringBatch: CompetenceExpiringRow[];

  do {
    compExpiringBatch = await checkCompetencesExpiring(
      lab,
      compExpiringOffset,
      BATCH_SIZE,
    );
    if (compExpiringBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${compExpiringBatch.length} expiring competences (offset ${compExpiringOffset})`,
      );
    }

    let batchFailures = 0;
    for (const comp of compExpiringBatch) {
      try {
        await notify("COMPETENCE_EXPIRING", {
          competenceId: comp.id,
          organizationId: comp.organization_id,
        });

        await recordScheduledNotification(lab, {
          organizationId: comp.organization_id,
          type: "COMPETENCE_EXPIRING",
          entityType: "competence",
          entityId: comp.id,
          scheduledFor: comp.expires_at,
          leadTimeDays: 30,
        });

        competencesExpiringProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(
          `[Scheduled] Error processing expiring competence ${comp.id}:`,
          { error },
        );
      }
    }

    compExpiringOffset += batchFailures;
  } while (compExpiringBatch.length === BATCH_SIZE);

  return competencesExpiringProcessed;
}

export async function processCompetencesExpired(
  lab: OrgSession,
): Promise<number> {
  let competencesExpiredProcessed = 0;

  let compExpiredOffset = 0;
  let compExpiredBatch: CompetenceExpiredRow[];

  do {
    compExpiredBatch = await checkCompetencesExpired(
      lab,
      compExpiredOffset,
      BATCH_SIZE,
    );
    if (compExpiredBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${compExpiredBatch.length} expired competences (offset ${compExpiredOffset})`,
      );
    }

    let batchFailures = 0;
    for (const comp of compExpiredBatch) {
      try {
        await lab.transaction(async (client) => {
          await client.query(
            `UPDATE personnel_competence SET status = 'EXPIRED' WHERE id = $1 AND status = 'ACTIVE'`,
            [comp.id],
          );
          await client.query(
            `INSERT INTO personnel_competence_audit_log (organization_id, competence_id, action, changes, performed_by)
             VALUES ($1, $2, 'expire', $3, 'system')`,
            [
              comp.organization_id,
              comp.id,
              JSON.stringify({
                status: { old: "ACTIVE", new: "EXPIRED" },
                autoExpired: true,
              }),
            ],
          );
        });

        await notify("COMPETENCE_EXPIRED", {
          competenceId: comp.id,
          organizationId: comp.organization_id,
        });

        await recordScheduledNotification(lab, {
          organizationId: comp.organization_id,
          type: "COMPETENCE_EXPIRED",
          entityType: "competence",
          entityId: comp.id,
          scheduledFor: comp.expires_at,
          leadTimeDays: 0,
        });

        competencesExpiredProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(
          `[Scheduled] Error processing expired competence ${comp.id}:`,
          { error },
        );
      }
    }

    compExpiredOffset += batchFailures;
  } while (compExpiredBatch.length === BATCH_SIZE);

  return competencesExpiredProcessed;
}

export async function processVisitReminders(lab: OrgSession): Promise<number> {
  let visitsProcessed = 0;

  let visitOffset = 0;
  let visitBatch: VisitDueRow[];

  do {
    visitBatch = await checkVisitsDueSoon(lab, visitOffset, BATCH_SIZE);
    if (visitBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${visitBatch.length} upcoming visits (offset ${visitOffset})`,
      );
    }

    let batchFailures = 0;
    for (const visit of visitBatch) {
      try {
        await notify("VISIT_REMINDER", { visitId: visit.id });

        await recordScheduledNotification(lab, {
          organizationId: visit.organization_id,
          type: "VISIT_REMINDER",
          entityType: "visit",
          entityId: visit.id,
          scheduledFor: visit.scheduled_at,
          leadTimeDays: 3,
        });

        visitsProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(`[Scheduled] Error processing visit ${visit.id}:`, { error });
      }
    }

    visitOffset += batchFailures;
  } while (visitBatch.length === BATCH_SIZE);

  return visitsProcessed;
}

export async function processSigningCertificatesExpiring(
  lab: OrgSession,
): Promise<number> {
  let signingCertsProcessed = 0;

  let signingCertOffset = 0;
  let signingCertBatch: SigningCertificateExpiringRow[];

  do {
    signingCertBatch = await checkSigningCertificatesExpiring(
      lab,
      signingCertOffset,
      BATCH_SIZE,
    );
    if (signingCertBatch.length > 0) {
      console.log(
        `[Scheduled] Evaluating ${signingCertBatch.length} signing certificates (offset ${signingCertOffset})`,
      );
    }

    const now = new Date();
    for (const cert of signingCertBatch) {
      try {
        const decision = decideSigningCertificateExpiryAlert({
          leadDays: SIGNING_CERTIFICATE_EXPIRY_LEAD_DAYS,
          validUntil: cert.valid_until,
          now,
          alreadyAlertedLeadDays: cert.alerted_lead_days,
        });

        if (!decision.shouldAlert || decision.leadTimeDays === null) {
          continue;
        }

        await notify("SIGNING_CERTIFICATE_EXPIRING", {
          certificateId: cert.id,
          organizationId: cert.organization_id,
          context: {
            daysRemaining: decision.daysUntilExpiry,
          },
        });

        await recordScheduledNotification(lab, {
          organizationId: cert.organization_id,
          type: "SIGNING_CERTIFICATE_EXPIRING",
          entityType: "signing_certificate",
          entityId: cert.id,
          scheduledFor: cert.valid_until,
          leadTimeDays: decision.leadTimeDays,
        });

        signingCertsProcessed++;
      } catch (error) {
        log.error(
          `[Scheduled] Error processing signing certificate ${cert.id}:`,
          { error },
        );
      }
    }

    signingCertOffset += signingCertBatch.length;
  } while (signingCertBatch.length === BATCH_SIZE);

  return signingCertsProcessed;
}

export async function processAccreditationsExpiring(
  lab: OrgSession,
): Promise<number> {
  let accreditationsProcessed = 0;

  let accreditationOffset = 0;
  let accreditationBatch: AccreditationExpiringRow[];

  do {
    accreditationBatch = await checkAccreditationsExpiring(
      lab,
      accreditationOffset,
      BATCH_SIZE,
    );
    if (accreditationBatch.length > 0) {
      console.log(
        `[Scheduled] Evaluating ${accreditationBatch.length} accreditations (offset ${accreditationOffset})`,
      );
    }

    const accreditationNow = new Date();
    for (const row of accreditationBatch) {
      try {
        const decision = decideSigningCertificateExpiryAlert({
          validUntil: row.valid_until,
          now: labToday(accreditationNow, resolveLabTimeZone(row.time_zone)),
          alreadyAlertedLeadDays: row.alerted_lead_days,
        });

        if (!decision.shouldAlert || decision.leadTimeDays === null) {
          continue;
        }

        await notify("ACCREDITATION_EXPIRING", {
          organizationId: row.organization_id,
          context: {
            daysRemaining: decision.daysUntilExpiry,
            validUntil: row.valid_until,
          },
        });

        await recordScheduledNotification(lab, {
          organizationId: row.organization_id,
          type: "ACCREDITATION_EXPIRING",
          entityType: "organization_accreditation",
          entityId: 0,
          scheduledFor: row.valid_until,
          leadTimeDays: decision.leadTimeDays,
        });

        accreditationsProcessed++;
      } catch (error) {
        log.error(
          `[Scheduled] Error processing accreditation for org ${row.organization_id}:`,
          { error },
        );
      }
    }

    accreditationOffset += accreditationBatch.length;
  } while (accreditationBatch.length === BATCH_SIZE);

  return accreditationsProcessed;
}

export async function processAccreditedScopeLinesExpiring(
  lab: OrgSession,
): Promise<number> {
  let scopeLinesProcessed = 0;

  let scopeLineOffset = 0;
  let scopeLineBatch: AccreditedScopeLineExpiringRow[];

  do {
    scopeLineBatch = await checkAccreditedScopeLinesExpiring(
      lab,
      scopeLineOffset,
      BATCH_SIZE,
    );
    if (scopeLineBatch.length > 0) {
      console.log(
        `[Scheduled] Evaluating ${scopeLineBatch.length} accredited-scope lines (offset ${scopeLineOffset})`,
      );
    }

    const scopeLineNow = new Date();
    for (const row of scopeLineBatch) {
      try {
        const decision = decideSigningCertificateExpiryAlert({
          validUntil: row.valid_until,
          now: scopeLineNow,
          alreadyAlertedLeadDays: row.alerted_lead_days,
        });

        if (!decision.shouldAlert || decision.leadTimeDays === null) {
          continue;
        }

        await notify("ACCREDITED_SCOPE_LINE_EXPIRING", {
          scopeLineId: row.id,
          organizationId: row.organization_id,
          context: {
            daysRemaining: decision.daysUntilExpiry,
          },
        });

        await recordScheduledNotification(lab, {
          organizationId: row.organization_id,
          type: "ACCREDITED_SCOPE_LINE_EXPIRING",
          entityType: "accredited_scope_line",
          entityId: row.id,
          scheduledFor: row.valid_until,
          leadTimeDays: decision.leadTimeDays,
        });

        scopeLinesProcessed++;
      } catch (error) {
        log.error(
          `[Scheduled] Error processing accredited-scope line ${row.id}:`,
          { error },
        );
      }
    }

    scopeLineOffset += scopeLineBatch.length;
  } while (scopeLineBatch.length === BATCH_SIZE);

  return scopeLinesProcessed;
}

export async function processPtPlanDue(lab: OrgSession): Promise<number> {
  let ptPlanItemsProcessed = 0;

  let ptPlanOffset = 0;
  let ptPlanBatch: PtPlanDueRow[];

  do {
    ptPlanBatch = await checkPtPlanDue(lab, ptPlanOffset, BATCH_SIZE);
    if (ptPlanBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${ptPlanBatch.length} PT plan items (offset ${ptPlanOffset})`,
      );
    }

    let batchFailures = 0;
    for (const planItem of ptPlanBatch) {
      try {
        await notify("PT_PLAN_DUE", {
          planItemId: planItem.id,
          organizationId: planItem.organization_id,
        });

        await recordScheduledNotification(lab, {
          organizationId: planItem.organization_id,
          type: "PT_PLAN_DUE",
          entityType: "pt_plan_item",
          entityId: planItem.id,
          scheduledFor: planItem.next_due_at,
          leadTimeDays: 90,
        });

        ptPlanItemsProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(`[Scheduled] Error processing PT plan item ${planItem.id}:`, {
          error,
        });
      }
    }
    ptPlanOffset += batchFailures;
  } while (ptPlanBatch.length === BATCH_SIZE);

  return ptPlanItemsProcessed;
}

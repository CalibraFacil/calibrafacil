import { type OrgSession } from "../pdf-render.js";
import { labToday, resolveLabTimeZone } from "@calibra-facil/shared";
import {
  decideSigningCertificateExpiryAlert,
  SIGNING_CERTIFICATE_EXPIRY_LEAD_DAYS,
  planNotifications,
} from "@calibra-facil/notifications";
import {
  checkAccreditationsExpiring,
  checkAccreditedScopeLinesExpiring,
  checkCompetencesExpired,
  checkCompetencesExpiring,
  checkSigningCertificatesExpiring,
  checkVisitsDueSoon,
} from "./queries-people-certificates.js";
import { sweepReminderPages } from "./shared.js";
import { checkPtPlanDue } from "./queries-assets-standards.js";

export function processCompetencesExpiring(lab: OrgSession): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "expiring competences",
    advance: "failures",
    page: (offset, size) => checkCompetencesExpiring(lab, offset, size),
    reminder: (comp) => ({
      label: `expiring competence ${comp.id}`,
      notifications: () =>
        planNotifications("COMPETENCE_EXPIRING", {
          competenceId: comp.id,
          organizationId: comp.organization_id,
        }),
      schedule: {
        type: "COMPETENCE_EXPIRING",
        entityType: "competence",
        entityId: comp.id,
        scheduledFor: comp.expires_at,
        leadTimeDays: 30,
      },
    }),
  });
}

export function processCompetencesExpired(lab: OrgSession): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "expired competences",
    advance: "failures",
    page: (offset, size) => checkCompetencesExpired(lab, offset, size),
    reminder: (comp) => ({
      label: `expired competence ${comp.id}`,
      notifications: async () => {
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
        return planNotifications("COMPETENCE_EXPIRED", {
          competenceId: comp.id,
          organizationId: comp.organization_id,
        });
      },
      schedule: {
        type: "COMPETENCE_EXPIRED",
        entityType: "competence",
        entityId: comp.id,
        scheduledFor: comp.expires_at,
        leadTimeDays: 0,
      },
    }),
  });
}

export function processVisitReminders(lab: OrgSession): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "upcoming visits",
    advance: "failures",
    page: (offset, size) => checkVisitsDueSoon(lab, offset, size),
    reminder: (visit) => ({
      label: `visit ${visit.id}`,
      notifications: () =>
        planNotifications("VISIT_REMINDER", { visitId: visit.id }),
      schedule: {
        type: "VISIT_REMINDER",
        entityType: "visit",
        entityId: visit.id,
        scheduledFor: visit.scheduled_at,
        leadTimeDays: 3,
      },
    }),
  });
}

export function processSigningCertificatesExpiring(
  lab: OrgSession,
): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "signing certificates",
    advance: "page",
    page: (offset, size) => checkSigningCertificatesExpiring(lab, offset, size),
    reminder: (cert, now) => {
      const decision = decideSigningCertificateExpiryAlert({
        leadDays: SIGNING_CERTIFICATE_EXPIRY_LEAD_DAYS,
        validUntil: cert.valid_until,
        now,
        alreadyAlertedLeadDays: cert.alerted_lead_days,
      });
      if (!decision.shouldAlert || decision.leadTimeDays === null) return null;
      return {
        label: `signing certificate ${cert.id}`,
        notifications: () =>
          planNotifications("SIGNING_CERTIFICATE_EXPIRING", {
            certificateId: cert.id,
            organizationId: cert.organization_id,
            context: { daysRemaining: decision.daysUntilExpiry },
          }),
        schedule: {
          type: "SIGNING_CERTIFICATE_EXPIRING",
          entityType: "signing_certificate",
          entityId: cert.id,
          scheduledFor: cert.valid_until,
          leadTimeDays: decision.leadTimeDays,
        },
      };
    },
  });
}

export function processAccreditationsExpiring(
  lab: OrgSession,
): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "accreditations",
    advance: "page",
    page: (offset, size) => checkAccreditationsExpiring(lab, offset, size),
    reminder: (row, now) => {
      const decision = decideSigningCertificateExpiryAlert({
        validUntil: row.valid_until,
        now: labToday(now, resolveLabTimeZone(row.time_zone)),
        alreadyAlertedLeadDays: row.alerted_lead_days,
      });
      if (!decision.shouldAlert || decision.leadTimeDays === null) return null;
      return {
        label: `accreditation for org ${row.organization_id}`,
        notifications: () =>
          planNotifications("ACCREDITATION_EXPIRING", {
            organizationId: row.organization_id,
            context: {
              daysRemaining: decision.daysUntilExpiry,
              validUntil: row.valid_until,
            },
          }),
        schedule: {
          type: "ACCREDITATION_EXPIRING",
          entityType: "organization_accreditation",
          entityId: 0,
          scheduledFor: row.valid_until,
          leadTimeDays: decision.leadTimeDays,
        },
      };
    },
  });
}

export function processAccreditedScopeLinesExpiring(
  lab: OrgSession,
): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "accredited-scope lines",
    advance: "page",
    page: (offset, size) =>
      checkAccreditedScopeLinesExpiring(lab, offset, size),
    reminder: (row, now) => {
      const decision = decideSigningCertificateExpiryAlert({
        validUntil: row.valid_until,
        now,
        alreadyAlertedLeadDays: row.alerted_lead_days,
      });
      if (!decision.shouldAlert || decision.leadTimeDays === null) return null;
      return {
        label: `accredited-scope line ${row.id}`,
        notifications: () =>
          planNotifications("ACCREDITED_SCOPE_LINE_EXPIRING", {
            scopeLineId: row.id,
            organizationId: row.organization_id,
            context: { daysRemaining: decision.daysUntilExpiry },
          }),
        schedule: {
          type: "ACCREDITED_SCOPE_LINE_EXPIRING",
          entityType: "accredited_scope_line",
          entityId: row.id,
          scheduledFor: row.valid_until,
          leadTimeDays: decision.leadTimeDays,
        },
      };
    },
  });
}

export function processPtPlanDue(lab: OrgSession): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "PT plan items",
    advance: "failures",
    page: (offset, size) => checkPtPlanDue(lab, offset, size),
    reminder: (planItem) => ({
      label: `PT plan item ${planItem.id}`,
      notifications: () =>
        planNotifications("PT_PLAN_DUE", {
          planItemId: planItem.id,
          organizationId: planItem.organization_id,
        }),
      schedule: {
        type: "PT_PLAN_DUE",
        entityType: "pt_plan_item",
        entityId: planItem.id,
        scheduledFor: planItem.next_due_at,
        leadTimeDays: 90,
      },
    }),
  });
}

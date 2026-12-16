import { type OrgSession } from "../pdf-render.js";
import { planNotifications } from "@calibra-facil/notifications";
import {
  checkAssetsDueForLegalVerification,
  checkAssetsDueForRecalibration,
  checkOverdueJobs,
  checkStandardsExpired,
  checkStandardsExpiring,
} from "./queries-assets-standards.js";
import { sweepReminderPages } from "./shared.js";

export function processAssetsDueForRecalibration(
  lab: OrgSession,
): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "assets",
    advance: "failures",
    page: (offset, size) => checkAssetsDueForRecalibration(lab, offset, size),
    reminder: (asset) => ({
      label: `asset ${asset.id}`,
      notifications: () =>
        planNotifications("ASSET_DUE_FOR_RECALIBRATION", {
          assetId: asset.id,
          organizationId: asset.organization_id,
        }),
      schedule: {
        type: "ASSET_DUE_FOR_RECALIBRATION",
        entityType: "asset",
        entityId: asset.id,
        scheduledFor: asset.next_calibration_date,
        leadTimeDays: 7,
      },
    }),
  });
}

export function processAssetsDueForLegalVerification(
  lab: OrgSession,
): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "legal-verification reminders",
    advance: "failures",
    page: (offset, size) =>
      checkAssetsDueForLegalVerification(lab, offset, size),
    reminder: (legalAsset) => ({
      label: `legal-verification for asset ${legalAsset.id}`,
      notifications: () =>
        planNotifications("ASSET_DUE_FOR_LEGAL_VERIFICATION", {
          assetId: legalAsset.id,
          organizationId: legalAsset.organization_id,
        }),
      schedule: {
        type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
        entityType: "asset",
        entityId: legalAsset.id,
        scheduledFor: legalAsset.next_legal_verification_date,
        leadTimeDays: 30,
      },
    }),
  });
}

export function processStandardsExpiring(lab: OrgSession): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "standards",
    advance: "failures",
    page: (offset, size) => checkStandardsExpiring(lab, offset, size),
    reminder: (standard) => ({
      label: `standard ${standard.id}`,
      notifications: () =>
        planNotifications("STANDARD_EXPIRING", {
          standardId: standard.id,
          organizationId: standard.organization_id,
        }),
      schedule: {
        type: "STANDARD_EXPIRING",
        entityType: "standard",
        entityId: standard.id,
        scheduledFor: standard.next_calibration_date,
        leadTimeDays: 30,
      },
    }),
  });
}

export function processStandardsExpired(lab: OrgSession): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "expired standards",
    advance: "failures",
    page: (offset, size) => checkStandardsExpired(lab, offset, size),
    reminder: (standard) => ({
      label: `expired standard ${standard.id}`,
      notifications: () =>
        planNotifications("STANDARD_EXPIRED", {
          standardId: standard.id,
          organizationId: standard.organization_id,
        }),
      schedule: {
        type: "STANDARD_EXPIRED",
        entityType: "standard",
        entityId: standard.id,
        scheduledFor: standard.next_calibration_date,
        leadTimeDays: 0,
      },
    }),
  });
}

export function processOverdueJobs(lab: OrgSession): Promise<number> {
  return sweepReminderPages(lab, {
    noun: "overdue jobs",
    advance: "failures",
    page: (offset, size) => checkOverdueJobs(lab, offset, size),
    reminder: (job) => ({
      label: `job ${job.id}`,
      notifications: () => planNotifications("JOB_OVERDUE", { jobId: job.id }),
      schedule: {
        type: "JOB_OVERDUE",
        entityType: "job",
        entityId: job.id,
        scheduledFor: job.due_date,
        leadTimeDays: 0,
      },
    }),
  });
}

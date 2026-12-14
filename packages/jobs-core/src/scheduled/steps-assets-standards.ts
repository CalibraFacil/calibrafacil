import { type OrgSession } from "../pdf-render.js";
import { notify } from "@calibra-facil/notifications";
import {
  type AssetDueRow,
  type AssetLegalVerificationDueRow,
  type OverdueJobRow,
  type StandardExpiredRow,
  type StandardExpiringRow,
} from "./types.js";
import {
  checkAssetsDueForLegalVerification,
  checkAssetsDueForRecalibration,
  checkOverdueJobs,
  checkStandardsExpired,
  checkStandardsExpiring,
} from "./queries-assets-standards.js";
import { BATCH_SIZE, recordScheduledNotification } from "./shared.js";
import { log } from "../log";

export async function processAssetsDueForRecalibration(
  lab: OrgSession,
): Promise<number> {
  let assetsProcessed = 0;

  let assetOffset = 0;
  let assetBatch: AssetDueRow[];

  do {
    assetBatch = await checkAssetsDueForRecalibration(
      lab,
      assetOffset,
      BATCH_SIZE,
    );
    if (assetBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${assetBatch.length} assets (offset ${assetOffset})`,
      );
    }

    let batchFailures = 0;
    for (const asset of assetBatch) {
      try {
        await notify("ASSET_DUE_FOR_RECALIBRATION", {
          assetId: asset.id,
          organizationId: asset.organization_id,
        });

        await recordScheduledNotification(lab, {
          organizationId: asset.organization_id,
          type: "ASSET_DUE_FOR_RECALIBRATION",
          entityType: "asset",
          entityId: asset.id,
          scheduledFor: asset.next_calibration_date,
          leadTimeDays: 7,
        });

        assetsProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(`[Scheduled] Error processing asset ${asset.id}:`, { error });
      }
    }

    assetOffset += batchFailures;
  } while (assetBatch.length === BATCH_SIZE);

  return assetsProcessed;
}

export async function processAssetsDueForLegalVerification(
  lab: OrgSession,
): Promise<number> {
  let legalVerificationsProcessed = 0;

  let legalOffset = 0;
  let legalBatch: AssetLegalVerificationDueRow[];

  do {
    legalBatch = await checkAssetsDueForLegalVerification(
      lab,
      legalOffset,
      BATCH_SIZE,
    );
    if (legalBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${legalBatch.length} legal-verification reminders (offset ${legalOffset})`,
      );
    }

    let batchFailures = 0;
    for (const legalAsset of legalBatch) {
      try {
        await notify("ASSET_DUE_FOR_LEGAL_VERIFICATION", {
          assetId: legalAsset.id,
          organizationId: legalAsset.organization_id,
        });

        await recordScheduledNotification(lab, {
          organizationId: legalAsset.organization_id,
          type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
          entityType: "asset",
          entityId: legalAsset.id,
          scheduledFor: legalAsset.next_legal_verification_date,
          leadTimeDays: 30,
        });

        legalVerificationsProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(
          `[Scheduled] Error processing legal-verification for asset ${legalAsset.id}:`,
          { error },
        );
      }
    }

    legalOffset += batchFailures;
  } while (legalBatch.length === BATCH_SIZE);

  return legalVerificationsProcessed;
}

export async function processStandardsExpiring(
  lab: OrgSession,
): Promise<number> {
  let standardsProcessed = 0;

  let standardOffset = 0;
  let standardBatch: StandardExpiringRow[];

  do {
    standardBatch = await checkStandardsExpiring(
      lab,
      standardOffset,
      BATCH_SIZE,
    );
    if (standardBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${standardBatch.length} standards (offset ${standardOffset})`,
      );
    }

    let batchFailures = 0;
    for (const standard of standardBatch) {
      try {
        await notify("STANDARD_EXPIRING", {
          standardId: standard.id,
          organizationId: standard.organization_id,
        });

        await recordScheduledNotification(lab, {
          organizationId: standard.organization_id,
          type: "STANDARD_EXPIRING",
          entityType: "standard",
          entityId: standard.id,
          scheduledFor: standard.next_calibration_date,
          leadTimeDays: 30,
        });

        standardsProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(`[Scheduled] Error processing standard ${standard.id}:`, {
          error,
        });
      }
    }

    standardOffset += batchFailures;
  } while (standardBatch.length === BATCH_SIZE);

  return standardsProcessed;
}

export async function processStandardsExpired(
  lab: OrgSession,
): Promise<number> {
  let standardsExpiredProcessed = 0;

  let expiredOffset = 0;
  let expiredBatch: StandardExpiredRow[];

  do {
    expiredBatch = await checkStandardsExpired(lab, expiredOffset, BATCH_SIZE);
    if (expiredBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${expiredBatch.length} expired standards (offset ${expiredOffset})`,
      );
    }

    let batchFailures = 0;
    for (const standard of expiredBatch) {
      try {
        await notify("STANDARD_EXPIRED", {
          standardId: standard.id,
          organizationId: standard.organization_id,
        });

        await recordScheduledNotification(lab, {
          organizationId: standard.organization_id,
          type: "STANDARD_EXPIRED",
          entityType: "standard",
          entityId: standard.id,
          scheduledFor: standard.next_calibration_date,
          leadTimeDays: 0,
        });

        standardsExpiredProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(
          `[Scheduled] Error processing expired standard ${standard.id}:`,
          { error },
        );
      }
    }

    expiredOffset += batchFailures;
  } while (expiredBatch.length === BATCH_SIZE);

  return standardsExpiredProcessed;
}

export async function processOverdueJobs(lab: OrgSession): Promise<number> {
  let jobsProcessed = 0;

  let jobOffset = 0;
  let jobBatch: OverdueJobRow[];

  do {
    jobBatch = await checkOverdueJobs(lab, jobOffset, BATCH_SIZE);
    if (jobBatch.length > 0) {
      console.log(
        `[Scheduled] Processing ${jobBatch.length} overdue jobs (offset ${jobOffset})`,
      );
    }

    let batchFailures = 0;
    for (const job of jobBatch) {
      try {
        await notify("JOB_OVERDUE", { jobId: job.id });

        await recordScheduledNotification(lab, {
          organizationId: job.organization_id,
          type: "JOB_OVERDUE",
          entityType: "job",
          entityId: job.id,
          scheduledFor: job.due_date,
          leadTimeDays: 0,
        });

        jobsProcessed++;
      } catch (error) {
        batchFailures++;
        log.error(`[Scheduled] Error processing job ${job.id}:`, { error });
      }
    }

    jobOffset += batchFailures;
  } while (jobBatch.length === BATCH_SIZE);

  return jobsProcessed;
}

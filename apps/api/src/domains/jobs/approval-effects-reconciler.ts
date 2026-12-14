import { withOrg, SYSTEM_ACTOR } from "../../lib/org-context";
import { systemDb } from "@calibra-facil/db";
import {
  appQueueJob,
  asset,
  assetOotAuditLog,
  assetOotEvent,
  calibrationJob,
  type JobStatus,
} from "@calibra-facil/db/schema";
import type { QueueMessage } from "@calibra-facil/schemas";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { advanceAssetCalibrationDates } from "../assets";
import { recordAssetOotEvent } from "./oot/asset-oot-events";
import { stageBackgroundJob } from "../../lib/background-job-outbox";
import { enqueueBackgroundJob } from "../../lib/background-jobs";
import { log } from "../../lib/logger";
import { reportServerError } from "../../lib/observability";

const RECONCILE_GRACE_MINUTES = 15;
const RECONCILE_LOOKBACK_DAYS = 30;
const DEFAULT_BATCH_SIZE = 200;

const APPROVED_STATUSES: JobStatus[] = [
  "GENERATING_PDF",
  "RENDER_FAILED",
  "APPROVED",
  "SUPERSEDED",
];

const CURRENT_VERDICT_STATUSES: JobStatus[] = [
  "GENERATING_PDF",
  "RENDER_FAILED",
  "APPROVED",
];

export type ApprovalEffectsReconcileResult = {
  ootEventsCreated: number;
  assetDatesAdvanced: number;
  notificationsRestaged: number;
  failures: number;
  ootGapsOlderThanWindow: number;
};

export type ApprovalEffectsReconcileOptions = {
  now?: Date;
  graceMinutes?: number;
  lookbackDays?: number;
  batchSize?: number;
};

type Candidate = { organizationId: string; jobId: number };

export async function reconcileApprovalEffects(
  options: ApprovalEffectsReconcileOptions = {},
): Promise<ApprovalEffectsReconcileResult> {
  const now = options.now ?? new Date();
  const graceMinutes = options.graceMinutes ?? RECONCILE_GRACE_MINUTES;
  const lookbackDays = options.lookbackDays ?? RECONCILE_LOOKBACK_DAYS;
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const newest = new Date(now.getTime() - graceMinutes * 60_000);
  const oldest = new Date(now.getTime() - lookbackDays * 24 * 60 * 60_000);

  const result: ApprovalEffectsReconcileResult = {
    ootEventsCreated: 0,
    assetDatesAdvanced: 0,
    notificationsRestaged: 0,
    failures: 0,
    ootGapsOlderThanWindow: 0,
  };
  const afterCommit: QueueMessage[] = [];

  const missingEvents: Candidate[] = await systemDb
    .select({
      organizationId: calibrationJob.organizationId,
      jobId: calibrationJob.id,
    })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.asFoundConformity, "NON_CONFORMING"),
        inArray(calibrationJob.status, CURRENT_VERDICT_STATUSES),
        isNotNull(calibrationJob.approvedBy),
        gte(calibrationJob.approvedAt, oldest),
        lte(calibrationJob.approvedAt, newest),
        notExists(
          systemDb
            .select({ one: sql`1` })
            .from(assetOotEvent)
            .where(eq(assetOotEvent.jobId, calibrationJob.id)),
        ),
      ),
    )
    .orderBy(calibrationJob.approvedAt)
    .limit(batchSize);

  for (const candidate of missingEvents) {
    try {
      const staged = await repairMissingOotEvent(candidate, afterCommit);
      if (staged === null) continue;
      result.ootEventsCreated += 1;
    } catch (error) {
      result.failures += 1;
      reportServerError(error, {
        surface: "approval-reconciler",
        tags: { step: "oot-event", jobId: String(candidate.jobId) },
      });
    }
  }

  const [older] = await systemDb
    .select({ count: sql<number>`count(*)::int` })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.asFoundConformity, "NON_CONFORMING"),
        inArray(calibrationJob.status, CURRENT_VERDICT_STATUSES),
        isNotNull(calibrationJob.approvedBy),
        lt(calibrationJob.approvedAt, oldest),
        notExists(
          systemDb
            .select({ one: sql`1` })
            .from(assetOotEvent)
            .where(eq(assetOotEvent.jobId, calibrationJob.id)),
        ),
      ),
    );
  result.ootGapsOlderThanWindow = older?.count ?? 0;
  if (result.ootGapsOlderThanWindow > 0) {
    log("warn", "approval_reconciler_oot_gaps_not_repaired", {
      jobs: result.ootGapsOlderThanWindow,
      olderThanDays: lookbackDays,
    });
  }

  const jobDate = sql`coalesce(${calibrationJob.performedAt}, ${calibrationJob.approvedAt})`;
  const staleDates: Candidate[] = await systemDb
    .select({
      organizationId: calibrationJob.organizationId,
      jobId: calibrationJob.id,
    })
    .from(calibrationJob)
    .innerJoin(asset, eq(asset.id, calibrationJob.assetId))
    .where(
      and(
        inArray(calibrationJob.status, APPROVED_STATUSES),
        isNotNull(calibrationJob.approvedBy),
        gte(calibrationJob.approvedAt, oldest),
        lte(calibrationJob.approvedAt, newest),
        isNull(asset.deletedAt),
        or(
          isNull(asset.lastCalibrationDate),
          sql`${asset.lastCalibrationDate} < (${jobDate})::date`,
        ),
      ),
    )
    .orderBy(desc(jobDate))
    .limit(batchSize);

  for (const candidate of staleDates) {
    try {
      const advanced = await repairStaleAssetDates(candidate);
      if (advanced) result.assetDatesAdvanced += 1;
    } catch (error) {
      result.failures += 1;
      reportServerError(error, {
        surface: "approval-reconciler",
        tags: { step: "asset-dates", jobId: String(candidate.jobId) },
      });
    }
  }

  const unnotified = await systemDb
    .select({
      eventId: assetOotEvent.id,
      organizationId: assetOotEvent.labOrganizationId,
      approvedBy: calibrationJob.approvedBy,
    })
    .from(assetOotEvent)
    .innerJoin(calibrationJob, eq(calibrationJob.id, assetOotEvent.jobId))
    .where(
      and(
        isNotNull(calibrationJob.approvedBy),
        inArray(calibrationJob.status, CURRENT_VERDICT_STATUSES),
        gte(assetOotEvent.createdAt, oldest),
        lte(assetOotEvent.createdAt, newest),
        notExists(
          systemDb
            .select({ one: sql`1` })
            .from(assetOotAuditLog)
            .where(
              and(
                eq(assetOotAuditLog.eventId, assetOotEvent.id),
                eq(assetOotAuditLog.action, "notify"),
              ),
            ),
        ),
        notExists(
          systemDb
            .select({ one: sql`1` })
            .from(appQueueJob)
            .where(
              and(
                eq(appQueueJob.type, "ASSET_OOT_NOTIFICATION"),
                inArray(appQueueJob.status, ["PENDING", "PROCESSING"]),
                sql`${appQueueJob.payload} ->> 'eventId' = ${assetOotEvent.id}::text`,
              ),
            ),
        ),
      ),
    )
    .orderBy(assetOotEvent.createdAt)
    .limit(batchSize);

  for (const event of unnotified) {
    if (event.approvedBy === null) continue;
    const message: QueueMessage = {
      type: "ASSET_OOT_NOTIFICATION",
      eventId: event.eventId,
      organizationId: event.organizationId,
      userId: event.approvedBy,
    };
    try {
      const staged = await withOrg(
        event.organizationId,
        SYSTEM_ACTOR,
        ({ tx }) => stageBackgroundJob(tx, message),
      );
      if (!staged) afterCommit.push(message);
      result.notificationsRestaged += 1;
    } catch (error) {
      result.failures += 1;
      reportServerError(error, {
        surface: "approval-reconciler",
        tags: {
          step: "restage-oot-notification",
          eventId: String(event.eventId),
        },
      });
    }
  }

  for (const message of afterCommit) {
    try {
      await enqueueBackgroundJob(message);
    } catch (error) {
      reportServerError(error, {
        surface: "approval-reconciler",
        tags: { step: "dispatch", type: message.type ?? "CERTIFICATE_RENDER" },
      });
    }
  }

  console.info("[approval-reconciler] done", result);
  return result;
}

async function repairMissingOotEvent(
  candidate: Candidate,
  afterCommit: QueueMessage[],
): Promise<boolean | null> {
  const outcome = await withOrg(
    candidate.organizationId,
    SYSTEM_ACTOR,
    async ({ o, tx }) => {
      const [job] = await o
        .select({
          assetId: calibrationJob.assetId,
          customerId: calibrationJob.customerId,
          approvedBy: calibrationJob.approvedBy,
          approvedAt: calibrationJob.approvedAt,
        })
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.id, candidate.jobId),
            eq(calibrationJob.asFoundConformity, "NON_CONFORMING"),
            inArray(calibrationJob.status, CURRENT_VERDICT_STATUSES),
          ),
        )
        .limit(1)
        .for("share");
      if (!job?.approvedBy || !job.approvedAt) return null;

      const event = await recordAssetOotEvent(o, {
        jobId: candidate.jobId,
        assetId: job.assetId,
        customerId: job.customerId,
        labOrganizationId: candidate.organizationId,
        detectedAt: job.approvedAt,
        actorUserId: job.approvedBy,
        reconciled: true,
      });
      if (!event) return null;

      const message: QueueMessage = {
        type: "ASSET_OOT_NOTIFICATION",
        eventId: event.eventId,
        organizationId: candidate.organizationId,
        userId: job.approvedBy,
      };
      return { message, staged: await stageBackgroundJob(tx, message) };
    },
  );
  if (!outcome) return null;
  if (!outcome.staged) afterCommit.push(outcome.message);
  return outcome.staged !== null;
}

async function repairStaleAssetDates(candidate: Candidate): Promise<boolean> {
  const applied = await withOrg(
    candidate.organizationId,
    SYSTEM_ACTOR,
    async ({ o }) => {
      const [job] = await o
        .select({
          assetId: calibrationJob.assetId,
          performedAt: calibrationJob.performedAt,
          approvedAt: calibrationJob.approvedAt,
          approvedBy: calibrationJob.approvedBy,
        })
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.id, candidate.jobId),
            inArray(calibrationJob.status, APPROVED_STATUSES),
          ),
        )
        .limit(1)
        .for("share");
      if (!job?.approvedBy) return null;

      return advanceAssetCalibrationDates(o, {
        assetId: job.assetId,
        calibrationDate: job.performedAt ?? job.approvedAt ?? null,
        performedBy: job.approvedBy,
        source: "job_approval_reconciliation",
      });
    },
  );
  return applied !== null;
}

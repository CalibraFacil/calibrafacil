import { systemDb as ownerDb } from "@calibra-facil/db";
import { forceCompleteQueueJob } from "@calibra-facil/db/queue";
import {
  appQueueJob,
  calibrationJob,
  calibrationRequest,
  jobAuditLog,
  nonConformance,
  notification,
} from "@calibra-facil/db/schema";
import { processBackgroundJob } from "@calibra-facil/jobs-core";
import { parseBackgroundJobMessage } from "@calibra-facil/schemas";
import { and, asc, desc, eq, gt } from "drizzle-orm";

import { createWorkerRuntimeEnv } from "../../lib/runtime-env";
import { LAB_ID } from "./api";
import type { SeedContext } from "./context";
import { inboxEvent, inboxState, type InboxEvent } from "./inbox-plan";
import type { SeedJob } from "./jobs";

const HOUR_MS = 3_600_000;

async function occurredAt(event: InboxEvent): Promise<Date | null> {
  switch (event.kind) {
    case "job-submitted": {
      const [row] = await ownerDb
        .select({ at: jobAuditLog.performedAt })
        .from(jobAuditLog)
        .where(
          and(
            eq(jobAuditLog.jobId, event.jobId),
            eq(jobAuditLog.action, "submit"),
          ),
        )
        .orderBy(desc(jobAuditLog.id))
        .limit(1);
      return row?.at ?? null;
    }
    case "job-rejected": {
      const [row] = await ownerDb
        .select({ at: calibrationJob.rejectedAt })
        .from(calibrationJob)
        .where(eq(calibrationJob.id, event.jobId))
        .limit(1);
      return row?.at ?? null;
    }
    case "nc": {
      const [row] = await ownerDb
        .select({ at: nonConformance.detectedAt })
        .from(nonConformance)
        .where(
          and(
            eq(nonConformance.id, event.ncId),
            eq(nonConformance.organizationId, LAB_ID),
          ),
        )
        .limit(1);
      return row?.at ?? null;
    }
    case "request": {
      const [row] = await ownerDb
        .select({ at: calibrationRequest.createdAt })
        .from(calibrationRequest)
        .where(
          and(
            eq(calibrationRequest.id, event.requestId),
            eq(calibrationRequest.organizationId, LAB_ID),
          ),
        )
        .limit(1);
      return row?.at ?? null;
    }
  }
}

async function lastNotificationId(): Promise<number> {
  const [row] = await ownerDb
    .select({ id: notification.id })
    .from(notification)
    .orderBy(desc(notification.id))
    .limit(1);
  return row?.id ?? 0;
}

export async function deliverOpenWorkNotifications(
  ctx: SeedContext,
  jobs: readonly SeedJob[],
): Promise<void> {
  const work = {
    inReview: new Set(
      jobs
        .filter((job) => job.planned.final === "REVIEW")
        .map((job) => job.jobId),
    ),
    rejected: new Set(
      jobs
        .filter((job) => job.planned.final === "REJECTED")
        .map((job) => job.jobId),
    ),
    organizationId: LAB_ID,
  };
  await ownerDb
    .delete(notification)
    .where(eq(notification.organizationId, LAB_ID));
  const pending = await ownerDb
    .select({ id: appQueueJob.id, payload: appQueueJob.payload })
    .from(appQueueJob)
    .where(
      and(
        eq(appQueueJob.type, "NOTIFICATION"),
        eq(appQueueJob.status, "PENDING"),
      ),
    )
    .orderBy(asc(appQueueJob.id));
  const env = createWorkerRuntimeEnv();
  let delivered = 0;
  for (const row of pending) {
    const parsed = parseBackgroundJobMessage(row.payload);
    const event = parsed.ok ? inboxEvent(parsed.message, work) : null;
    if (!parsed.ok || !event) continue;
    const at = await occurredAt(event);
    const state = at ? inboxState(at, ctx.now) : null;
    if (!at || !state?.show) continue;
    const before = await lastNotificationId();
    await processBackgroundJob(env, parsed.message);
    await forceCompleteQueueJob(row.id);
    const rows = await ownerDb
      .update(notification)
      .set({ createdAt: at })
      .where(gt(notification.id, before))
      .returning({ id: notification.id });
    if (state.read) {
      await ownerDb
        .update(notification)
        .set({
          status: "READ",
          readAt: new Date(at.getTime() + 2 * HOUR_MS),
        })
        .where(gt(notification.id, before));
    }
    delivered += rows.length;
  }
  ctx.log(`  inbox: ${delivered} notifications about open work`);
}

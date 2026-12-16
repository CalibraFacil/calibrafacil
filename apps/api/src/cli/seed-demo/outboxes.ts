import { systemDb as ownerDb } from "@calibra-facil/db";
import { forceCompleteQueueJob } from "@calibra-facil/db/queue";
import {
  appQueueJob,
  calibrationJob,
  serviceOrderEmailOutbox,
} from "@calibra-facil/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";

import type { SeedContext } from "./context";
import { DEMO_LABS } from "./labs";

const LAB_IDS = DEMO_LABS.map((lab) => lab.id);

export async function settleOutboxes(ctx: SeedContext): Promise<void> {
  const seededJobIds = new Set(
    (
      await ownerDb
        .select({ id: calibrationJob.id })
        .from(calibrationJob)
        .where(inArray(calibrationJob.organizationId, LAB_IDS))
    ).map((row) => row.id),
  );
  const pending = await ownerDb
    .select({ id: appQueueJob.id, payload: appQueueJob.payload })
    .from(appQueueJob)
    .where(
      and(
        eq(appQueueJob.type, "JOB_APPROVED_NOTIFICATION"),
        eq(appQueueJob.status, "PENDING"),
      ),
    );
  let notices = 0;
  for (const row of pending) {
    const jobId: unknown =
      typeof row.payload === "object" && row.payload !== null
        ? Reflect.get(row.payload, "jobId")
        : undefined;
    if (typeof jobId !== "number" || !seededJobIds.has(jobId)) continue;
    await forceCompleteQueueJob(row.id);
    notices += 1;
  }
  const mails = await ownerDb
    .update(serviceOrderEmailOutbox)
    .set({ processedAt: ctx.now })
    .where(
      and(
        inArray(serviceOrderEmailOutbox.organizationId, LAB_IDS),
        isNull(serviceOrderEmailOutbox.processedAt),
      ),
    )
    .returning({ id: serviceOrderEmailOutbox.id });
  ctx.log(
    `  history: ${notices} approval notices and ${mails.length} service-order e-mails marked as already sent`,
  );
}

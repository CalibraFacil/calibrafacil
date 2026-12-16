import { systemDb as ownerDb } from "@calibra-facil/db";
import { forceCompleteQueueJob } from "@calibra-facil/db/queue";
import { appQueueJob, serviceOrderEmailOutbox } from "@calibra-facil/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";

import type { SeedContext } from "./context";
import { DEMO_LABS } from "./labs";

const LAB_IDS = DEMO_LABS.map((lab) => lab.id);

export async function settleOutboxes(ctx: SeedContext): Promise<void> {
  const pending = await ownerDb
    .select({ id: appQueueJob.id })
    .from(appQueueJob)
    .where(
      and(
        eq(appQueueJob.type, "NOTIFICATION"),
        eq(appQueueJob.status, "PENDING"),
      ),
    );
  for (const row of pending) {
    await forceCompleteQueueJob(row.id);
  }
  const notices = pending.length;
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
    `  history: ${notices} notifications and ${mails.length} service-order e-mails marked as already sent`,
  );
}

import type { QueueJobType } from "@calibra-facil/schemas";
import { systemDb as ownerDb } from "@calibra-facil/db";
import { forceCompleteQueueJob } from "@calibra-facil/db/queue";
import { appQueueJob, serviceOrder } from "@calibra-facil/db/schema";
import { parseQueueMessage } from "@calibra-facil/schemas";
import { processBackgroundJob } from "@calibra-facil/jobs-core";
import { and, asc, eq, inArray } from "drizzle-orm";

import { createWorkerRuntimeEnv } from "../../lib/runtime-env";
import { DEMO_LABS } from "./labs";
import type { SeedContext } from "./context";

const SERVICE_ORDER_DOCUMENTS: QueueJobType[] = [
  "SERVICE_ORDER_INTAKE_DOCUMENT",
  "SERVICE_ORDER_TAG",
  "SERVICE_ORDER_QUOTE",
  "SERVICE_ORDER_DELIVERY_RECEIPT",
];

export async function renderServiceOrderDocuments(
  ctx: SeedContext,
): Promise<void> {
  const orders = new Set(
    (
      await ownerDb
        .select({ id: serviceOrder.id })
        .from(serviceOrder)
        .where(
          inArray(
            serviceOrder.organizationId,
            DEMO_LABS.map((lab) => lab.id),
          ),
        )
    ).map((row) => row.id),
  );
  const queued = await ownerDb
    .select({ id: appQueueJob.id, payload: appQueueJob.payload })
    .from(appQueueJob)
    .where(
      and(
        eq(appQueueJob.status, "PENDING"),
        inArray(appQueueJob.type, SERVICE_ORDER_DOCUMENTS),
      ),
    )
    .orderBy(asc(appQueueJob.id));

  const env = createWorkerRuntimeEnv();
  let rendered = 0;
  for (const row of queued) {
    const parsed = parseQueueMessage(row.payload);
    if (
      !parsed.ok ||
      !("serviceOrderId" in parsed.message) ||
      !orders.has(parsed.message.serviceOrderId)
    ) {
      continue;
    }
    await processBackgroundJob(env, parsed.message);
    await forceCompleteQueueJob(row.id);
    rendered += 1;
  }
  ctx.log(`  service-order documents: ${rendered} rendered`);
}

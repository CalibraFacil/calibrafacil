import { enqueueQueueJob, type QueueExecutor } from "@calibra-facil/db/queue";
import type { BackgroundJobMessage } from "@calibra-facil/schemas";
import { routesToDatabaseQueue } from "./background-job-routing";

export type StagedBackgroundJob = { queueJobId: number };

export async function stageBackgroundJob(
  executor: QueueExecutor,
  message: BackgroundJobMessage,
): Promise<StagedBackgroundJob | null> {
  if (!routesToDatabaseQueue(message)) {
    return null;
  }
  const queueJobId = await enqueueQueueJob(message, { executor });
  return { queueJobId };
}

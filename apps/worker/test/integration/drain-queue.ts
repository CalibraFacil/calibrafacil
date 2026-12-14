import {
  processQueueBatch,
  type QueueRuntimeConfig,
  type WorkerEnv,
} from "../../src/queue-runtime";

export async function drainQueue(
  env: WorkerEnv,
  config: QueueRuntimeConfig,
  maxBatches = 1_000,
  isStopping: () => boolean = () => false,
): Promise<number> {
  let processed = 0;
  for (let batch = 0; batch < maxBatches && !isStopping(); batch += 1) {
    const count = await processQueueBatch(env, config, isStopping);
    if (count === 0) break;
    processed += count;
  }

  return processed;
}

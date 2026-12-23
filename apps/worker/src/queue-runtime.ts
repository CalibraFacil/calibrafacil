import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import {
  loadWorkerConfig,
  readJobsConfig,
  setProcessEnvDefault,
} from "@calibra-facil/config";
import {
  claimQueueJobs,
  completeQueueJob,
  failQueueJob,
  releaseStaleQueueJobs,
  type ClaimedQueueJob,
  type QueueLane,
} from "@calibra-facil/db/queue";
import { rejectDeadLetteredCertificateRenders } from "@calibra-facil/db/queue-render-recovery";
import {
  appQueueJobReceiptKey,
  claimQueueReceipt,
  completeQueueReceipt,
  readQueueReceiptsMode,
  releaseQueueReceipt,
  type QueueReceiptClaim,
  type QueueReceiptsMode,
} from "@calibra-facil/db/queue-receipts";
import { processBackgroundJob, type Env } from "@calibra-facil/jobs-core";
import { createJobsEnv } from "@calibra-facil/jobs-core/runtime-env";
import { log } from "./log";

export type WorkerEnv = Env;

export type QueueRuntimeConfig = {
  workerId: string;
  batchSize: number;
  pollIntervalMs: number;
  staleAfterMs: number;
  lane?: QueueLane;
};

export function defaultWorkerId(): string {
  return `${hostname()}-${process.pid}-${randomBytes(4).toString("hex")}`;
}

export function readQueueConfig(): QueueRuntimeConfig {
  const jobs = readJobsConfig();
  return {
    workerId: jobs.workerId ?? defaultWorkerId(),
    batchSize: jobs.queueBatchSize,
    pollIntervalMs: jobs.queuePollIntervalMs,
    staleAfterMs: jobs.queueStaleAfterMs,
  };
}

export function createWorkerEnv(): WorkerEnv {
  const config = loadWorkerConfig();
  setProcessEnvDefault("NODE_ENV", "production");

  return createJobsEnv(config);
}

type ReceiptDecision = {
  job: ClaimedQueueJob;
  run: boolean;
  owned: boolean;
};

async function decideWithReceipt(
  job: ClaimedQueueJob,
  workerId: string,
  mode: QueueReceiptsMode,
): Promise<ReceiptDecision> {
  if (mode === "off") return { job, run: true, owned: false };

  const key = appQueueJobReceiptKey(job.id);
  let claim: QueueReceiptClaim;
  try {
    claim = await claimQueueReceipt({ jobType: job.type, idempotencyKey: key });
  } catch (error) {
    log.error(
      `[QueueReceipt] ledger unavailable — running job ${job.id} without receipt`,
      { error },
    );
    return { job, run: true, owned: false };
  }

  if (claim.outcome === "claimed") return { job, run: true, owned: true };

  log.warn(
    `[QueueReceipt] duplicate delivery (${mode}): type=${job.type} key=${key} state=${claim.outcome}`,
  );
  if (mode === "shadow") return { job, run: true, owned: false };

  if (claim.outcome === "duplicate-completed") {
    await completeQueueJob(job.id, workerId);
  } else {
    await failQueueJob(
      job.id,
      workerId,
      "queue receipt lease held by another worker",
    );
  }
  return { job, run: false, owned: false };
}

async function settleReceipt(
  decision: ReceiptDecision,
  succeeded: boolean,
): Promise<void> {
  if (!decision.owned) return;
  const params = {
    jobType: decision.job.type,
    idempotencyKey: appQueueJobReceiptKey(decision.job.id),
  };
  try {
    await (succeeded
      ? completeQueueReceipt(params)
      : releaseQueueReceipt(params));
  } catch (error) {
    log.error(
      `[QueueReceipt] failed to settle receipt for job ${decision.job.id}`,
      { error },
    );
  }
}

async function claimAndProcessBatch(
  env: WorkerEnv,
  { workerId, batchSize, lane }: QueueRuntimeConfig,
  isStopping: () => boolean,
): Promise<number> {
  const mode = readQueueReceiptsMode();
  let claimedCount = 0;

  for (let slot = 0; slot < batchSize; slot += 1) {
    if (isStopping()) break;
    // oxlint-disable-next-line eslint/no-await-in-loop
    const [job] = await claimQueueJobs(workerId, 1, lane);
    if (!job) break;
    claimedCount += 1;

    // oxlint-disable-next-line eslint/no-await-in-loop
    const decision = await decideWithReceipt(job, workerId, mode);
    if (!decision.run) continue;

    console.log(`[Worker] Claimed queue job ${job.id}`);
    // oxlint-disable-next-line eslint/no-await-in-loop
    await processClaimedJob(env, decision, workerId);
  }

  return claimedCount;
}

async function processClaimedJob(
  env: WorkerEnv,
  decision: ReceiptDecision,
  workerId: string,
): Promise<void> {
  const { job } = decision;

  try {
    await processBackgroundJob(env, job.payload, {
      attempt: job.attempts,
      maxAttempts: job.maxAttempts,
    });
  } catch (error) {
    log.error(`[Worker] Queue job ${job.id} failed`, { error });
    if (await failQueueJob(job.id, workerId, error)) {
      await settleReceipt(decision, false);
    }
    return;
  }

  if (await completeQueueJob(job.id, workerId)) {
    await settleReceipt(decision, true);
  }
}

async function reclaimStaleJobs(staleAfterMs: number): Promise<void> {
  const { deadLettered } = await releaseStaleQueueJobs(staleAfterMs);
  if (deadLettered.length === 0) return;

  log.error(
    `[Worker] Dead-lettered ${deadLettered.length} queue job(s) whose lease expired on the final attempt`,
  );
  await rejectDeadLetteredCertificateRenders(deadLettered).catch((error) => {
    log.error("[Worker] Failed to reject dead-lettered renders", { error });
  });
}

export async function processQueueBatch(
  env: WorkerEnv,
  config: QueueRuntimeConfig,
  isStopping: () => boolean = () => false,
): Promise<number> {
  await reclaimStaleJobs(config.staleAfterMs);
  return claimAndProcessBatch(env, config, isStopping);
}

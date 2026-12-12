import { enqueueQueueJob, isQueueMessage } from "@calibra-facil/db/queue";
import {
  parseBackgroundJobMessage,
  type BackgroundJobMessage,
} from "@calibra-facil/schemas";
import { createWorkerRuntimeEnv } from "./runtime-env";
import { getBackgroundJobsMode } from "./background-job-routing";
import { reportServerError } from "./observability";

// Loaded on first use, not at import: the handlers of jobs-core (certificate
// rendering, signing, ...) are only needed where a job runs in this process.
async function processInProcess(message: BackgroundJobMessage) {
  const { processBackgroundJob } = await import("@calibra-facil/jobs-core");
  await processBackgroundJob(createWorkerRuntimeEnv(), message);
}

type DispatchOptions = {
  /**
   * Runs after the job settled IN THIS PROCESS (in-process dispatch only; a
   * job the worker claims from the database queue never calls it). A failure
   * is reported like the job's own.
   */
  afterLocalRun?: () => Promise<void>;
};

function runLocalBackgroundJob(
  message: BackgroundJobMessage,
  options: DispatchOptions = {},
) {
  const type = message.type ?? "CERTIFICATE_RENDER";
  queueMicrotask(() => {
    processInProcess(message)
      .catch((error) => {
        reportServerError(error, {
          surface: "background-jobs",
          tags: { step: "local-job", type },
        });
      })
      .then(() => options.afterLocalRun?.())
      .catch((error) => {
        reportServerError(error, {
          surface: "background-jobs",
          tags: { step: "after-local-run", type },
        });
      });
  });
}

// --- database queue ---------------------------------------------------------
//
// BACKGROUND_JOBS_MODE=queue writes every queue job to `app_queue_job` for the
// always-on worker (apps/worker/src/bun.ts) to claim by polling. The cron-only
// messages are not queue jobs, so they still run here.
async function enqueueToDatabaseQueue(
  message: BackgroundJobMessage,
  options: DispatchOptions,
) {
  if (!isQueueMessage(message)) {
    runLocalBackgroundJob(message, options);
    return { messageId: `local-${Date.now()}` };
  }

  const jobId = await enqueueQueueJob(message);
  return { messageId: `app-queue-${jobId}` };
}

export async function enqueueBackgroundJob(
  input: BackgroundJobMessage,
  options: DispatchOptions = {},
) {
  // Every dispatch path (the database queue, in-process) carries a message that
  // matched its job schema; a producer that built one by hand and got it wrong
  // fails here instead of in a consumer.
  const parsed = parseBackgroundJobMessage(input);
  if (!parsed.ok) {
    throw new Error(
      `Refusing to enqueue invalid background job: ${parsed.reason}`,
    );
  }
  const message = parsed.message;

  // A job that belongs to a change is staged with `ctx.emit` of `withOrg`, which
  // keeps it from leaving before the change is durable (also inside the desktop
  // sync's transaction scope). This is the dispatch itself.
  return dispatchBackgroundJob(message, options);
}

function dispatchBackgroundJob(
  message: BackgroundJobMessage,
  options: DispatchOptions,
) {
  if (getBackgroundJobsMode() === "queue") {
    return enqueueToDatabaseQueue(message, options);
  }
  runLocalBackgroundJob(message, options);
  return { messageId: `local-${Date.now()}` };
}

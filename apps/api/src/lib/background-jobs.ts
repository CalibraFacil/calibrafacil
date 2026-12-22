import { enqueueQueueJob, isQueueMessage } from "@calibra-facil/db/queue";
import {
  parseBackgroundJobMessage,
  type BackgroundJobMessage,
} from "@calibra-facil/schemas";
import { createWorkerRuntimeEnv } from "./runtime-env";
import { getBackgroundJobsMode } from "./background-job-routing";
import { reportServerError } from "./observability";

async function processInProcess(message: BackgroundJobMessage) {
  if (message.type === "METHOD_MONTE_CARLO_VALIDATION") {
    const { processMethodMonteCarloValidation } =
      await import("@calibra-facil/jobs-core/method-monte-carlo");
    await processMethodMonteCarloValidation(message);
    return;
  }
  const { processBackgroundJob } = await import("@calibra-facil/jobs-core");
  await processBackgroundJob(createWorkerRuntimeEnv(), message);
}

type DispatchOptions = {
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
  const parsed = parseBackgroundJobMessage(input);
  if (!parsed.ok) {
    throw new Error(
      `Refusing to enqueue invalid background job: ${parsed.reason}`,
    );
  }
  const message = parsed.message;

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

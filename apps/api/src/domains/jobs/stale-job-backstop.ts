import { readJobsConfig } from "@calibra-facil/config";
import {
  countRecoverableQueueJobs,
  releaseStaleQueueJobs,
  type DeadLetteredQueueJob,
  type ReleaseStaleQueueJobsResult,
} from "@calibra-facil/db/queue";
import { pruneQueueReceipts } from "@calibra-facil/db/queue-receipts";
import {
  rejectDeadLetteredCertificateRenders,
  rejectStuckCertificateRenders,
} from "@calibra-facil/db/queue-render-recovery";
import { reportServerError } from "../../lib/observability";

export type StaleJobBackstopResult = {
  released: number;
  deadLettered: number;
  rejectedRenders: number;
  stuckRendersRejected: number;
  pending: number;
  prunedReceipts: number;
};

export type StaleJobBackstopDeps = {
  releaseStaleJobs: (
    staleAfterMs: number,
  ) => Promise<ReleaseStaleQueueJobsResult>;
  rejectDeadLetteredRenders: (
    deadLettered: readonly DeadLetteredQueueJob[],
  ) => Promise<number>;
  rejectStuckRenders: (stuckAfterMs: number) => Promise<number>;
  countRecoverableJobs: () => Promise<number>;
  pruneReceipts: () => Promise<number>;
  staleAfterMs: number;
  stuckRenderAfterMs: number;
};

function defaultDeps(): StaleJobBackstopDeps {
  return {
    releaseStaleJobs: releaseStaleQueueJobs,
    rejectDeadLetteredRenders: rejectDeadLetteredCertificateRenders,
    rejectStuckRenders: rejectStuckCertificateRenders,
    countRecoverableJobs: countRecoverableQueueJobs,
    pruneReceipts: pruneQueueReceipts,
    staleAfterMs: readJobsConfig().queueStaleAfterMs,
    stuckRenderAfterMs: readJobsConfig().stuckRenderAfterMs,
  };
}

export async function runStaleJobBackstop(
  overrides: Partial<StaleJobBackstopDeps> = {},
): Promise<StaleJobBackstopResult> {
  const deps = { ...defaultDeps(), ...overrides };

  const { released, deadLettered } = await deps.releaseStaleJobs(
    deps.staleAfterMs,
  );

  const rejectedRenders = await deps
    .rejectDeadLetteredRenders(deadLettered)
    .catch((error) => {
      reportServerError(error, {
        surface: "queue-backstop",
        tags: { step: "reject-dead-lettered-renders" },
      });
      return 0;
    });

  const stuckRendersRejected = await deps
    .rejectStuckRenders(deps.stuckRenderAfterMs)
    .catch((error) => {
      reportServerError(error, {
        surface: "queue-backstop",
        tags: { step: "sweep-stuck-renders" },
      });
      return 0;
    });

  const pending = await deps.countRecoverableJobs();

  const prunedReceipts = await deps.pruneReceipts().catch((error) => {
    reportServerError(error, {
      surface: "queue-backstop",
      tags: { step: "prune-receipts" },
    });
    return 0;
  });

  return {
    released,
    deadLettered: deadLettered.length,
    rejectedRenders,
    stuckRendersRejected,
    pending,
    prunedReceipts,
  };
}

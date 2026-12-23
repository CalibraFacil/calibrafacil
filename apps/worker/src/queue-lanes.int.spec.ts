import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asc } from "drizzle-orm";
import { claimQueueJobs, enqueueQueueJob } from "@calibra-facil/db/queue";
import { appQueueJob } from "@calibra-facil/db/schema";
import { loadMathEngine } from "@calibra-facil/math-engine";
import { threadSimulator } from "@calibra-facil/jobs-core/monte-carlo-simulator";
import { db, truncateAll } from "../test/integration/db";
import { makeTestEnv } from "../test/integration/env";

const { workerQueue } = vi.hoisted(() => ({ workerQueue: vi.fn() }));

vi.mock("@calibra-facil/jobs-core", () => ({
  processBackgroundJob: workerQueue,
}));

import { createLanes } from "./lanes";
import { processQueueBatch, type QueueRuntimeConfig } from "./queue-runtime";

const CONFIG: QueueRuntimeConfig = {
  workerId: "lanes-test-worker",
  batchSize: 10,
  pollIntervalMs: 100,
  staleAfterMs: 10 * 60_000,
};

const VALIDATION = {
  type: "METHOD_MONTE_CARLO_VALIDATION",
  runId: 1,
  organizationId: "org-1",
} as const;

const certificate = (jobId: number) =>
  ({ type: "CERTIFICATE", jobId, userId: "user-1" }) as const;

beforeEach(async () => {
  vi.clearAllMocks();
  await truncateAll();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function rows() {
  return db.select().from(appQueueJob).orderBy(asc(appQueueJob.id));
}

describe("a certificate never waits for a Monte Carlo validation (real Postgres, real simulation)", () => {
  it("claims each type in its own lane, oldest first, and every type where no lane is asked", async () => {
    await enqueueQueueJob(VALIDATION);
    await enqueueQueueJob(certificate(1));
    const [short] = await claimQueueJobs("a", 1, "short");
    expect(short?.type).toBe("CERTIFICATE");
    expect(await claimQueueJobs("a", 1, "short")).toEqual([]);
    const [long] = await claimQueueJobs("b", 1, "long");
    expect(long?.type).toBe("METHOD_MONTE_CARLO_VALIDATION");
    await enqueueQueueJob(VALIDATION);
    const [any] = await claimQueueJobs("c", 1);
    expect(any?.type).toBe("METHOD_MONTE_CARLO_VALIDATION");
  });

  it("completes certificates asked during a validation while the validation still simulates", async () => {
    const engine = await loadMathEngine();
    let simulating = true;
    workerQueue.mockImplementation(async (_env, message) => {
      if (message.type !== "METHOD_MONTE_CARLO_VALIDATION") return;
      const simulator = threadSimulator(engine);
      while (simulating) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        await simulator.run({
          op: "model.evaluate",
          input: {
            formula: "a + b",
            quantities: {
              a: {
                estimate: "1",
                uncertainty: { kind: "rectangular", halfWidth: "0.1" },
              },
              b: {
                estimate: "1",
                uncertainty: { kind: "rectangular", halfWidth: "0.2" },
              },
            },
            coverageProbability: "0.95",
            degreesOfFreedomRule: "truncated",
          },
          options: { monteCarlo: { kind: "adaptive", significantDigits: 3 } },
        });
      }
      simulator.close();
    });
    const env = makeTestEnv();
    const errors: unknown[] = [];
    const lanes = createLanes({
      config: CONFIG,
      process: (config, isStopping) =>
        processQueueBatch(env, config, isStopping),
      onError: (error) => errors.push(error),
    });
    await enqueueQueueJob(VALIDATION);
    lanes.start();
    await vi.waitFor(async () => {
      expect((await rows())[0]?.status).toBe("PROCESSING");
    });
    const waits: number[] = [];
    for (const jobId of [1, 2, 3]) {
      const asked = performance.now();
      // oxlint-disable-next-line eslint/no-await-in-loop
      const id = await enqueueQueueJob(certificate(jobId));
      // oxlint-disable-next-line eslint/no-await-in-loop
      await vi.waitFor(
        async () => {
          const row = (await rows()).find((item) => item.id === id);
          expect(row?.status).toBe("COMPLETED");
        },
        { timeout: 15_000, interval: 50 },
      );
      waits.push(performance.now() - asked);
    }
    const validation = (await rows())[0];
    expect(validation).toMatchObject({ status: "PROCESSING", attempts: 1 });
    expect(Math.max(...waits)).toBeLessThan(15_000);
    simulating = false;
    await lanes.stop();
    expect((await rows())[0]?.status).toBe("COMPLETED");
    expect(errors).toEqual([]);
  });
});

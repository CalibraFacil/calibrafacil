import type { ShutdownPlan } from "@calibra-facil/shared/graceful-shutdown";

export type WorkerShutdownParts = {
  stopWork: () => Promise<void>;
  closeDatabases: () => Promise<void>;
  deadlineMs: number;
};

export function createWorkerShutdownPlan(
  parts: WorkerShutdownParts,
): ShutdownPlan {
  let settled: Promise<void> = Promise.resolve();
  return {
    stop: [
      {
        name: "queue polling",
        run: () => {
          settled = parts.stopWork();
        },
      },
    ],
    drain: [{ name: "job in progress", run: () => settled }],
    close: [{ name: "database pools", run: parts.closeDatabases }],
    deadlineMs: parts.deadlineMs,
  };
}

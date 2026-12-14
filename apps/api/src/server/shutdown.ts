import type { ShutdownPlan } from "@calibra-facil/shared/graceful-shutdown";

import type { InFlightRuns } from "../lib/cron-scheduler";

export type ApiShutdownParts = {
  stopServer: () => Promise<void>;
  stopCron: () => void;
  inFlightCron: InFlightRuns;
  closeDatabases: () => Promise<void>;
  flushErrors: () => Promise<void>;
  deadlineMs: number;
};

export function createApiShutdownPlan(parts: ApiShutdownParts): ShutdownPlan {
  let serverStopped: Promise<void> = Promise.resolve();
  return {
    stop: [
      {
        name: "http server",
        run: () => {
          serverStopped = parts.stopServer();
        },
      },
      { name: "cron scheduler", run: parts.stopCron },
    ],
    drain: [
      { name: "in-flight requests", run: () => serverStopped },
      { name: "running cron jobs", run: () => parts.inFlightCron.idle() },
    ],
    close: [
      { name: "error reporter", run: parts.flushErrors },
      { name: "database pools", run: parts.closeDatabases },
    ],
    deadlineMs: parts.deadlineMs,
  };
}

import {
  failFast,
  failFastAsync,
  loadWorkerConfig,
  parseEnvFile,
  rawEnv,
  readRuntimeConfig,
  setProcessEnvDefault,
} from "@calibra-facil/config";
import { closeDatabases } from "@calibra-facil/db";
import { assertRlsStartup } from "@calibra-facil/db/rls-startup";
import { installGracefulShutdown } from "@calibra-facil/shared/graceful-shutdown";
import { touchHeartbeat } from "./heartbeat.js";
import { createLanes } from "./lanes.js";
import {
  createWorkerEnv,
  processQueueBatch,
  readQueueConfig,
} from "./queue-runtime.js";
import { createWorkerShutdownPlan } from "./shutdown.js";
import { log } from "./log";

type BunRuntime = {
  file(path: URL): {
    exists(): Promise<boolean>;
    text(): Promise<string>;
  };
};

declare const Bun: BunRuntime;

const workerDirectory = new URL("..", import.meta.url);
const isProduction = rawEnv().NODE_ENV === "production";

async function loadLocalEnv() {
  if (isProduction) return;

  for (const filename of [".env", ".env.local"]) {
    const file = Bun.file(new URL(filename, workerDirectory));
    if (!(await file.exists())) continue;

    const localEnv = parseEnvFile(await file.text()).env;
    for (const [key, value] of Object.entries(localEnv)) {
      setProcessEnvDefault(key, value);
    }
  }
}

await loadLocalEnv();

failFast(() => loadWorkerConfig());
await failFastAsync(() => assertRlsStartup());

const config = readQueueConfig();
const env = createWorkerEnv();

console.log(`[Worker] Starting ${config.workerId}`);

const poll = createLanes({
  config,
  process: async (lane, isStopping) => {
    if (lane.lane === "long") return processQueueBatch(env, lane, isStopping);
    await touchHeartbeat();
    try {
      return await processQueueBatch(env, lane, isStopping);
    } finally {
      await touchHeartbeat();
    }
  },
  onError: (error) => {
    log.error("[Worker] queue poll failed", { error });
  },
});
poll.start();

installGracefulShutdown(
  createWorkerShutdownPlan({
    stopWork: () => poll.stop(),
    closeDatabases,
    deadlineMs: readRuntimeConfig().shutdownGraceMs,
  }),
);

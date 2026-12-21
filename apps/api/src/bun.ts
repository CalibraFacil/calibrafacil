import { CRON_ENTRIES } from "./cron/schedule";
import {
  failFast,
  failFastAsync,
  parseEnvFile,
  rawEnv,
  setProcessEnv,
} from "@calibra-facil/config";
import { closeDatabases } from "@calibra-facil/db";
import { assertRlsStartup } from "@calibra-facil/db/rls-startup";
import { installGracefulShutdown } from "@calibra-facil/shared/graceful-shutdown";
import { createApiApp } from "./app";
import { loadVerifiedMethodEngine } from "./lib/method-engine";
import {
  installMonteCarloRunner,
  workerMonteCarloRunner,
} from "./lib/monte-carlo-runner";
import { GET as dispatchCron } from "./cron/dispatch";
import { createInFlightRuns, startCronScheduler } from "./lib/cron-scheduler";
import { flushErrorReporter } from "./lib/observability";
import { createApiShutdownPlan } from "./server/shutdown";
import { buildApiBootEnv } from "./server/startup";

type BunServer = {
  hostname: string;
  port: number;
  stop(closeActiveConnections?: boolean): Promise<void>;
};

type BunRequestServer = {
  requestIP(request: Request): { address: string } | null;
};

type BunRuntime = {
  file(path: URL): {
    exists(): Promise<boolean>;
    text(): Promise<string>;
  };
  serve(options: {
    hostname: string;
    port: number;
    maxRequestBodySize?: number;
    fetch(
      request: Request,
      server: BunRequestServer,
    ): Response | Promise<Response>;
  }): BunServer;
};

declare const Bun: BunRuntime;

const appDirectory = new URL("..", import.meta.url);
const processEnv = rawEnv();
const isProduction = processEnv.NODE_ENV === "production";

async function loadLocalEnv() {
  if (isProduction) return {};

  const env: Record<string, string> = {};

  for (const filename of [".env", ".env.local"]) {
    const file = Bun.file(new URL(filename, appDirectory));
    if (await file.exists()) {
      Object.assign(env, parseEnvFile(await file.text()).env);
    }
  }

  return env;
}

async function createEnv() {
  const localEnv = await loadLocalEnv();
  const { bindings, config } = failFast(() =>
    buildApiBootEnv(processEnv, localEnv),
  );

  for (const [key, value] of Object.entries(bindings)) {
    if (typeof value === "string") {
      setProcessEnv(key, value);
    }
  }

  return { env: bindings, config };
}

const { env, config } = await createEnv();
await failFastAsync(() => assertRlsStartup());
const methodEngine = await loadVerifiedMethodEngine();
installMonteCarloRunner(
  workerMonteCarloRunner(
    methodEngine,
    () => new Worker(import.meta.resolve("@calibra-facil/math-engine/worker")),
  ),
);
const app = createApiApp({ methodEngine });
console.info(
  `Calculation engine ${methodEngine.identity.engineVersion} (contract ${methodEngine.identity.contractVersion}), module sha256 ${methodEngine.identity.moduleSha256} verified`,
);
const port = config.runtime.listenPort ?? 3000;
const hostname = config.runtime.host;

const server = Bun.serve({
  hostname,
  port,
  maxRequestBodySize: config.runtime.maxBodyBytes + 64 * 1024,
  // @ts-expect-error
  idleTimeout: 120,
  fetch(request, bunServer) {
    if (new URL(request.url).pathname.startsWith("/api/cron/")) {
      return dispatchCron(request);
    }
    const remoteAddress = bunServer.requestIP(request)?.address;
    return app.fetch(
      request,
      remoteAddress ? { ...env, REMOTE_ADDRESS: remoteAddress } : env,
    );
  },
});

console.info(
  `Calibra Facil API listening on http://${server.hostname}:${server.port}`,
);

const inFlightCron = createInFlightRuns();
let cronJobs: ReturnType<typeof startCronScheduler> = [];
if (config.jobs.cronScheduler === "internal") {
  cronJobs = startCronScheduler({
    entries: CRON_ENTRIES,
    dispatch: dispatchCron,
    secret: config.jobs.cronSecret,
    inFlight: inFlightCron,
  });
  console.info(`Scheduled ${cronJobs.length} cron jobs in-process (UTC)`);
}

installGracefulShutdown(
  createApiShutdownPlan({
    stopServer: () => server.stop(),
    stopCron: () => {
      for (const job of cronJobs) job.stop();
    },
    inFlightCron,
    closeDatabases,
    flushErrors: () => flushErrorReporter(),
    deadlineMs: config.runtime.shutdownGraceMs,
  }),
);

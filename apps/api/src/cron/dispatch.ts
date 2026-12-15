import { errorMessage } from "@calibra-facil/shared/telemetry";
import { timingSafeEqual } from "node:crypto";
import {
  readDatabaseConfig,
  readInstrumentCatalogConfig,
  readJobsConfig,
  readRuntimeConfig,
} from "@calibra-facil/config";
import { enqueueBackgroundJob } from "../lib/background-jobs";
import {
  dispatchContaAzulSync,
  processScheduledContaAzulIntegrationSyncs,
  processScheduledContaAzulPolls,
  processScheduledEInvoiceDelivery,
  processScheduledOmieWork,
  sweepIssuedCertificateAutomaticSends,
} from "../domains/finance";
import { processScheduledIntegrationSyncs } from "@calibra-facil/jobs-core/integrations";
import { processScheduledEmails } from "@calibra-facil/jobs-core/scheduled";
import {
  cleanupExpiredAuthRecords,
  reverifyPortalDomains,
  runRecordsPurge,
} from "../domains/org";
import {
  drainOotEmailOutbox,
  runCertificateDriftCheck,
  reconcileApprovalEffects,
  runAuditChainVerification,
  runStaleJobBackstop,
} from "../domains/jobs";
import { drainServiceOrderEmailOutbox } from "../domains/service-orders";
import { createWorkerRuntimeEnv } from "../lib/runtime-env";
import { runCron } from "./cron-run";
import {
  CRON_SCHEDULE,
  cronAliasTarget,
  isCronJobName,
  type CronJobName,
} from "./schedule";
import { purgeSyncChangeLog } from "../domains/sync";
import {
  createR2Client,
  downloadFromR2,
  r2EnvForStorageDependentWork,
  resolveBucketName,
} from "../lib/storage";
import { log } from "../lib/logger";
import { reportServerError } from "../lib/observability";

type CronTaskResult<T> = { ok: true; value: T } | { ok: false; error: string };

function isCronSecretRequired() {
  const runtime = readRuntimeConfig();
  return runtime.nodeEnv === "production";
}

function secretsEqual(expected: string, received: string | null) {
  if (received === null) {
    return false;
  }

  const expectedBytes = Buffer.from(expected, "utf8");
  const receivedBytes = Buffer.from(received, "utf8");

  if (expectedBytes.length !== receivedBytes.length) {
    return false;
  }

  return timingSafeEqual(expectedBytes, receivedBytes);
}

function isCronAuthorized(request: Request) {
  const secret = readJobsConfig().cronSecret;
  if (!secret) return !isCronSecretRequired();

  const authorization = request.headers.get("authorization");
  const bearerToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;

  return (
    secretsEqual(secret, bearerToken) ||
    secretsEqual(secret, request.headers.get("x-cron-secret"))
  );
}

function cronAuthFailureResponse() {
  const secretConfigured = Boolean(readJobsConfig().cronSecret);
  return Response.json(
    {
      error: secretConfigured ? "Unauthorized" : "CRON_SECRET não configurado",
    },
    { status: secretConfigured ? 401 : 503 },
  );
}

async function runCronTask<T>(
  name: string,
  task: () => Promise<T>,
): Promise<CronTaskResult<T>> {
  try {
    return { ok: true, value: await task() };
  } catch (error) {
    const message = errorMessage(error);
    reportServerError(error, { surface: "cron", tags: { task: name } });
    return { ok: false, error: message };
  }
}

async function runIntegrations() {
  const env = createWorkerRuntimeEnv();
  const integrationSyncs = await runCronTask("generic_http_syncs", () =>
    processScheduledIntegrationSyncs(env, {
      dispatch: async (message) => {
        await enqueueBackgroundJob(message);
      },
    }),
  );
  const contaAzulSyncs = await runCronTask("conta_azul_syncs", () =>
    processScheduledContaAzulIntegrationSyncs({
      env,
      dispatch: async (message) => {
        await dispatchContaAzulSync(message);
      },
    }),
  );
  const contaAzulPolling = await runCronTask("conta_azul_polling", () =>
    processScheduledContaAzulPolls({ env }),
  );
  const omie = await runCronTask("omie", () =>
    processScheduledOmieWork({ env }),
  );

  return { integrationSyncs, contaAzulSyncs, contaAzulPolling, omie };
}

function runCertificateDrift() {
  const r2Env = r2EnvForStorageDependentWork("run the certificate drift check");
  if (!r2Env) {
    log("warn", "drift_check_skipped_storage_unconfigured");
    return Promise.resolve({ checked: 0, drifted: 0, missing: 0, details: [] });
  }
  const client = createR2Client(r2Env);
  return runCertificateDriftCheck(async (_bucket, key) => {
    try {
      const bytes = await downloadFromR2(
        client,
        resolveBucketName(r2Env, "documents"),
        key,
      );
      return bytes ?? null;
    } catch {
      return null;
    }
  });
}

function scheduledEmailsEnv() {
  const database = readDatabaseConfig();
  return {
    DATABASE_URL: database.url ?? "",
    DATABASE_OWNER_URL: database.ownerUrl,
    DATABASE_RLS_MODE: database.rlsMode,
  };
}

type CronTask = {
  run: () => Promise<unknown>;
  failed?: (result: unknown) => boolean;
};

const CRON_TASKS = {
  integrations: { run: runIntegrations },
  "scheduled-emails": {
    run: () => processScheduledEmails(scheduledEmailsEnv()),
    failed: (result) =>
      typeof result === "object" &&
      result !== null &&
      Number(Reflect.get(result, "failures")) > 0,
  },
  "auth-maintenance": { run: cleanupExpiredAuthRecords },
  "service-order-emails": { run: drainServiceOrderEmailOutbox },
  "oot-emails": { run: drainOotEmailOutbox },
  "queue-backstop": { run: runStaleJobBackstop },
  "spc-recompute": {
    run: () => enqueueBackgroundJob({ type: "SPC_RECOMPUTE" }),
  },
  "email-domain-health": {
    run: () => enqueueBackgroundJob({ type: "EMAIL_DOMAIN_HEALTH" }),
  },
  "portal-domain-reverify": { run: () => reverifyPortalDomains() },
  "instrument-catalog-sync": {
    run: async () => {
      if (!readInstrumentCatalogConfig().syncEnabled) return { enabled: false };
      await enqueueBackgroundJob({ type: "INSTRUMENT_CATALOG_SYNC" });
      return { enabled: true };
    },
  },
  "einvoice-delivery": {
    run: () =>
      processScheduledEInvoiceDelivery({ env: createWorkerRuntimeEnv() }),
    failed: (result) =>
      typeof result === "object" &&
      result !== null &&
      ["retries", "polls", "lifecycles"].some((key) => {
        const part: unknown = Reflect.get(result, key);
        return (
          typeof part === "object" &&
          part !== null &&
          Number(Reflect.get(part, "failures")) > 0
        );
      }),
  },
  "retention-sweep": {
    run: () => enqueueBackgroundJob({ type: "RETENTION_SWEEP" }),
  },
  "certificate-drift": { run: runCertificateDrift },
  "records-purge": { run: runRecordsPurge },
  "sync-change-log-purge": { run: purgeSyncChangeLog },
  "approval-effects-reconcile": {
    run: reconcileApprovalEffects,
    failed: (result) =>
      typeof result === "object" &&
      result !== null &&
      Number(Reflect.get(result, "failures")) > 0,
  },
  "automatic-send": {
    run: () =>
      sweepIssuedCertificateAutomaticSends({ env: createWorkerRuntimeEnv() }),
    failed: (result) =>
      typeof result === "object" &&
      result !== null &&
      Number(Reflect.get(result, "failures")) > 0,
  },
  "audit-chain-verify": { run: runAuditChainVerification },
} satisfies Record<CronJobName, CronTask>;

function resolveJob(request: Request) {
  const segments = new URL(request.url).pathname.split("/").filter(Boolean);
  return segments[segments.length - 1] ?? "";
}

export async function GET(request: Request) {
  const requested = resolveJob(request);
  const aliasOf = cronAliasTarget(requested);
  const job = aliasOf ?? requested;
  if (!isCronJobName(job)) {
    return Response.json(
      { error: `Unknown cron job: ${job}` },
      { status: 404 },
    );
  }
  if (!isCronAuthorized(request)) {
    return cronAuthFailureResponse();
  }
  if (aliasOf) {
    log("warn", "cron_alias_deprecated", {
      path: `/api/cron/${requested}`,
      runs: job,
      use: `/api/cron/${job}`,
    });
  }
  const task: CronTask = CRON_TASKS[job];
  try {
    return await runCron(
      job,
      { leaseSeconds: CRON_SCHEDULE[job].leaseSeconds, failed: task.failed },
      task.run,
    );
  } catch (error) {
    const message = errorMessage(error);
    reportServerError(error, {
      surface: "cron",
      tags: { job, step: "handler-crashed" },
    });
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

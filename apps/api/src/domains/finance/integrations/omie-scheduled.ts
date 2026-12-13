import { integrationConnection } from "@calibra-facil/db/schema";
import {
  OMIE_SYNC_TARGETS,
  normalizeOmieConnectionConfig,
  type IntegrationSyncTarget,
  type IntegrationSyncTrigger,
  type OmieConnectionConfig,
} from "@calibra-facil/shared";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { eq } from "drizzle-orm";
import { reportServerError } from "../../../lib/observability";
import { orgDb } from "../../../lib/org-db";
import { createWorkerRuntimeEnv } from "../../../lib/runtime-env";
import { listActiveOmieConnections } from "./active-connections";
import { DEFAULT_INTEGRATION_SYNC_LIMIT } from "./constants";
import type { IntegrationsEnv } from "./integrations-env";
import {
  isOmiePaymentPollDue,
  OMIE_POLL_EVENTS,
  pollOmieReceivables,
} from "./omie-billing-poll";
import { failIntegrationSyncRun, writeIntegrationEvent } from "./records";
import { updateTargetScheduleConfig } from "./schedule-config";
import {
  buildNextScheduledRunAtFrom,
  createSyncRun,
  runIntegrationSync,
} from "./sync-run";
import { hasActiveSyncRun } from "./sync-state";

export type OmieSyncMessage = {
  integrationId: string;
  organizationId: string;
  runId: string;
  target: IntegrationSyncTarget;
  limit: number;
  trigger: IntegrationSyncTrigger;
};

/**
 * Starts an Omie sync in this process and returns without waiting for it, as
 * `dispatchContaAzulSync` does for Conta Azul: the Omie client lives in the
 * API's integrations module, not in `@calibra-facil/jobs-core`, so these runs
 * are never `app_queue_job` rows. The run row carries the outcome.
 */
export function dispatchOmieSync(message: OmieSyncMessage) {
  queueMicrotask(() => {
    runIntegrationSync({ ...message, env: createWorkerRuntimeEnv() }).catch(
      (error) => {
        reportServerError(error, {
          surface: "omie-local-sync",
          tags: {
            integrationId: message.integrationId,
            organizationId: message.organizationId,
            runId: message.runId,
            target: message.target,
          },
        });
      },
    );
  });
  return { messageId: `local-${Date.now()}` };
}

function isTargetEnabled(
  config: OmieConnectionConfig,
  target: IntegrationSyncTarget,
) {
  switch (target) {
    case "customer":
      return config.enabledTargets.customers;
    case "catalog_item":
      return config.enabledTargets.services;
    case "billing_document":
      return config.enabledTargets.billingDocuments;
    default:
      return false;
  }
}

function isOmieScheduledSyncDue(params: {
  config: OmieConnectionConfig;
  target: IntegrationSyncTarget;
  now: Date;
}) {
  if (!isTargetEnabled(params.config, params.target)) return false;
  const schedule = params.config.schedules[params.target];
  const next = schedule.nextScheduledRunAt
    ? new Date(schedule.nextScheduledRunAt)
    : null;
  return (
    schedule.mode === "scheduled" &&
    next !== null &&
    !Number.isNaN(next.getTime()) &&
    next.getTime() <= params.now.getTime()
  );
}

async function scheduleDueSyncs(params: {
  row: Awaited<ReturnType<typeof listActiveOmieConnections>>[number];
  now: Date;
  limit: number;
  dispatch: (message: OmieSyncMessage) => Promise<void> | void;
}) {
  const { row, now } = params;
  let config = normalizeOmieConnectionConfig(row.config);
  let started = 0;

  for (const target of OMIE_SYNC_TARGETS) {
    if (!isOmieScheduledSyncDue({ config, target, now })) continue;
    const lab = orgDb(row.organizationId);
    const active = await lab.transaction((o) =>
      hasActiveSyncRun(
        {
          integrationId: row.integrationId,
          organizationId: row.organizationId,
          target,
        },
        o,
      ),
    );
    if (active) continue;

    const schedule = config.schedules[target];
    const nextConfig = normalizeOmieConnectionConfig(
      updateTargetScheduleConfig({
        config,
        target,
        mode: "scheduled",
        frequency: schedule.frequency,
        lastScheduledRunAt: now.toISOString(),
        nextScheduledRunAt: buildNextScheduledRunAtFrom({
          frequency: schedule.frequency,
          from: now,
        }),
      }),
    );
    // The schedule advance, the run row and its event commit together.
    const runId = await lab.transaction(async (o) => {
      await o
        .update(integrationConnection)
        .set({ config: nextConfig, updatedAt: new Date() })
        .where(eq(integrationConnection.integrationId, row.integrationId));
      const created = await createSyncRun(
        {
          integrationId: row.integrationId,
          organizationId: row.organizationId,
          trigger: "scheduled",
          target,
          requestedLimit: params.limit,
        },
        o,
      );
      await writeIntegrationEvent(
        {
          integrationId: row.integrationId,
          organizationId: row.organizationId,
          runId: created,
          level: "info",
          event: "sync.scheduled_requested",
          message: "Sincronização agendada do Omie solicitada",
          details: { provider: "omie", target, trigger: "scheduled" },
        },
        o,
      );
      return created;
    });
    config = nextConfig;

    try {
      await params.dispatch({
        integrationId: row.integrationId,
        organizationId: row.organizationId,
        runId,
        target,
        limit: params.limit,
        trigger: "scheduled",
      });
      started += 1;
    } catch (error) {
      await failIntegrationSyncRun({
        integrationId: row.integrationId,
        organizationId: row.organizationId,
        runId,
        target,
        message: errorMessage(error),
        details: { trigger: "scheduled", phase: "dispatch" },
      });
    }
  }
  return started;
}

/**
 * The Omie cron sweep (`runIntegrations`): for every laboratory with an
 * active Omie connection, the targets whose schedule is due get a run, and
 * the receivables poll runs every 30 minutes. One laboratory failing does not
 * stop the others; a failure is recorded on its integration.
 */
export async function processScheduledOmieWork(params: {
  env: IntegrationsEnv;
  now?: Date;
  limit?: number;
  dispatch?: (message: OmieSyncMessage) => Promise<void> | void;
}) {
  const now = params.now ?? new Date();
  const rows = await listActiveOmieConnections();
  const dispatch =
    params.dispatch ?? ((message) => void dispatchOmieSync(message));
  let syncRuns = 0;
  let polls = 0;
  let failures = 0;

  for (const row of rows) {
    try {
      syncRuns += await scheduleDueSyncs({
        row,
        now,
        limit: params.limit ?? DEFAULT_INTEGRATION_SYNC_LIMIT,
        dispatch,
      });
    } catch (error) {
      failures += 1;
      reportServerError(error, {
        surface: "omie-scheduled-sync",
        tags: {
          integrationId: row.integrationId,
          organizationId: row.organizationId,
        },
      });
    }

    const config = normalizeOmieConnectionConfig(row.config);
    if (!config.enabledTargets.paymentStatusPolling) continue;
    try {
      const due = await isOmiePaymentPollDue({
        integrationId: row.integrationId,
        organizationId: row.organizationId,
        now,
      });
      if (!due) continue;
      await pollOmieReceivables({
        integrationId: row.integrationId,
        organizationId: row.organizationId,
        env: params.env,
        now,
      });
      polls += 1;
    } catch (error) {
      failures += 1;
      await orgDb(row.organizationId)
        .transaction((o) =>
          writeIntegrationEvent(
            {
              integrationId: row.integrationId,
              organizationId: row.organizationId,
              level: "error",
              event: OMIE_POLL_EVENTS.failed,
              message: `Falha na consulta de recebimentos do Omie: ${errorMessage(error)}`,
              details: { provider: "omie", trigger: "scheduled" },
            },
            o,
          ),
        )
        .catch((writeError: unknown) => {
          reportServerError(writeError, {
            surface: "omie-payment-poll",
            tags: { integrationId: row.integrationId },
          });
        });
    }
  }

  return { scannedIntegrations: rows.length, syncRuns, polls, failures };
}

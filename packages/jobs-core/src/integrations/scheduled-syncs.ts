import { normalizeGenericFinancialErpConfig } from "@calibra-facil/shared";
import type { IntegrationSyncTarget } from "@calibra-facil/shared";
import {
  DEFAULT_SYNC_LIMIT,
  INTEGRATION_TARGETS,
  type IntegrationSyncQueueMessage,
  type IntegrationWorkerEnv,
  type ScheduledIntegrationSyncOptions,
  calculateNextScheduledRunAt,
  getTargetSchedule,
  parseDate,
} from "./helpers.js";
import { fetchRuntime, updateIntegrationConfig } from "./runtime-db.js";
import { withOrgSession, withSystemDbClient } from "../pdf-render.js";
import { createSyncRun, hasActiveTargetRun } from "./runs.js";
import { processIntegrationSync } from "./process-sync.js";
import { log } from "../log";

type DueScheduledRun = {
  integrationId: string;
  organizationId: string;
  target: IntegrationSyncTarget;
  limit: number;
  trigger: "scheduled";
};

export class ScheduledIntegrationSyncError extends Error {
  constructor(
    readonly result: { scheduledRuns: number },
    readonly failures: ReadonlyArray<{
      integrationId: string;
      organizationId: string;
      error: unknown;
    }>,
  ) {
    super(
      `scheduled integration syncs: ${failures.length} integration(s) failed (${failures.map((failure) => failure.integrationId).join(", ")})`,
    );
    this.name = "ScheduledIntegrationSyncError";
  }
}

export async function processScheduledIntegrationSyncs(
  env: IntegrationWorkerEnv,
  options: ScheduledIntegrationSyncOptions = {},
): Promise<{ scheduledRuns: number }> {
  const integrations = await withSystemDbClient(env, (client) =>
    client.query(
      `
            SELECT
              oi.id,
              oi.organization_id,
              ic.config
            FROM organization_integration oi
            INNER JOIN integration_connection ic ON ic.integration_id = oi.id
            WHERE oi.status = 'ACTIVE'
              AND oi.provider = 'generic_http'
            `,
    ),
  );

  const now = new Date();
  const dueRuns: DueScheduledRun[] = [];
  const failures: Array<{
    integrationId: string;
    organizationId: string;
    error: unknown;
  }> = [];

  for (const row of integrations.rows) {
    const config = normalizeGenericFinancialErpConfig(row.config);

    const dueTargets = INTEGRATION_TARGETS.filter((target) => {
      const schedule = getTargetSchedule(config, target);
      const nextRun = parseDate(schedule.nextScheduledRunAt);
      return (
        schedule.mode === "scheduled" &&
        nextRun !== null &&
        nextRun.getTime() <= now.getTime()
      );
    });
    if (dueTargets.length === 0) continue;

    let idle: typeof dueTargets;
    try {
      idle = await withOrgSession(env, row.organization_id, async (lab) => {
        const targets: typeof dueTargets = [];
        for (const target of dueTargets) {
          const active = await lab.transaction((client) =>
            hasActiveTargetRun(client, {
              integrationId: row.id,
              organizationId: row.organization_id,
              target,
            }),
          );
          if (!active) targets.push(target);
        }
        return targets;
      });
    } catch (error) {
      failures.push({
        integrationId: row.id,
        organizationId: row.organization_id,
        error,
      });
      log.error("[IntegrationScheduler] Failed to check active runs", {
        integrationId: row.id,
        organizationId: row.organization_id,
        error,
      });
      continue;
    }

    for (const target of idle) {
      dueRuns.push({
        integrationId: row.id,
        organizationId: row.organization_id,
        target,
        limit: DEFAULT_SYNC_LIMIT,
        trigger: "scheduled",
      });
    }
  }

  for (const dueRun of dueRuns) {
    let runId: string | null;
    try {
      runId = await withOrgSession(env, dueRun.organizationId, (lab) =>
        lab.transaction(async (client) => {
          const runtime = await fetchRuntime(
            client,
            dueRun.integrationId,
            dueRun.organizationId,
          );

          if (!runtime) {
            return null;
          }

          const advancedConfig = normalizeGenericFinancialErpConfig({
            ...runtime.config,
            schedules: {
              ...runtime.config.schedules,
              [dueRun.target]: {
                ...runtime.config.schedules[dueRun.target],
                lastScheduledRunAt: now.toISOString(),
                nextScheduledRunAt: calculateNextScheduledRunAt(
                  runtime.config.schedules[dueRun.target].frequency,
                  now,
                ),
              },
            },
          });

          await updateIntegrationConfig(client, {
            integrationId: dueRun.integrationId,
            config: advancedConfig,
          });

          return createSyncRun(client, {
            integrationId: dueRun.integrationId,
            organizationId: dueRun.organizationId,
            target: dueRun.target,
            trigger: "scheduled",
            requestedLimit: dueRun.limit,
          });
        }),
      );
    } catch (error) {
      failures.push({
        integrationId: dueRun.integrationId,
        organizationId: dueRun.organizationId,
        error,
      });
      log.error("[IntegrationScheduler] Failed to schedule a run", {
        integrationId: dueRun.integrationId,
        organizationId: dueRun.organizationId,
        target: dueRun.target,
        error,
      });
      continue;
    }

    if (!runId) {
      continue;
    }

    const message: IntegrationSyncQueueMessage = {
      type: "INTEGRATION_SYNC",
      integrationId: dueRun.integrationId,
      organizationId: dueRun.organizationId,
      runId,
      target: dueRun.target,
      limit: dueRun.limit,
      trigger: dueRun.trigger,
    };

    try {
      if (options.dispatch) {
        await options.dispatch(message);
      } else {
        await processIntegrationSync(env, message);
      }
    } catch (error) {
      log.error("[IntegrationScheduler] Failed scheduled run", {
        integrationId: dueRun.integrationId,
        organizationId: dueRun.organizationId,
        target: dueRun.target,
        runId,
        error,
      });
    }
  }

  const result = { scheduledRuns: dueRuns.length };
  if (failures.length > 0) {
    throw new ScheduledIntegrationSyncError(result, failures);
  }
  return result;
}

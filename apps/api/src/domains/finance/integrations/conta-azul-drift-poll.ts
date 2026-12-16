import { orgDb } from "../../../lib/org-db";
import { toRecord } from "@calibra-facil/shared/record";
import { integrationConnection } from "@calibra-facil/db/schema";
import {
  normalizeContaAzulConnectionConfig,
  type IntegrationSyncCursor,
  type RemoteStatusPollResult,
} from "@calibra-facil/shared";
import { eq } from "drizzle-orm";
import type { IntegrationsEnv } from "./integrations-env";
import { writeIntegrationEvent } from "./records";
import {
  getIntegrationCursor,
  upsertIntegrationCursor,
} from "./conta-azul-schedule-state";
import { CONTA_AZUL_DRIFT_CURSOR_TYPE, contaAzulPollEvents } from "./constants";
import { createContaAzulAdapterForRecord } from "./conta-azul-auth";
import { requireLabContaAzulIntegration } from "./integration-access";

export async function pollContaAzulRemoteDrift(params: {
  integrationId: string;
  organizationId: string;
  env: IntegrationsEnv;
  limit?: number;
}): Promise<RemoteStatusPollResult> {
  const record = await requireLabContaAzulIntegration(
    params.organizationId,
    params.integrationId,
  );

  const config = normalizeContaAzulConnectionConfig(record.connection.config);
  if (!config.enabledTargets.driftChecks) {
    throw new Error("Verificação de drift da Conta Azul está desativada");
  }

  const storedCursor = await orgDb(params.organizationId).transaction((o) =>
    getIntegrationCursor(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        cursorType: CONTA_AZUL_DRIFT_CURSOR_TYPE,
      },
      o,
    ),
  );
  const adapter = await createContaAzulAdapterForRecord({
    record,
    env: params.env,
  });
  if (!adapter.pollRemoteDrift) {
    throw new Error("Provider Conta Azul sem suporte a verificação de drift");
  }

  const cursor: IntegrationSyncCursor = {
    cursorType: CONTA_AZUL_DRIFT_CURSOR_TYPE,
    lastRemoteUpdatedAt:
      storedCursor?.lastRemoteUpdatedAt?.toISOString() ??
      config.polling.driftLastCheckedAt,
    lastSuccessfulPollAt:
      storedCursor?.lastSuccessfulPollAt?.toISOString() ?? null,
    nextPage:
      typeof storedCursor?.nextPage === "number" && storedCursor.nextPage > 0
        ? storedCursor.nextPage
        : null,
    state: {
      ...toRecord(storedCursor?.state),
      requestedLimit: Math.max(1, Math.min(params.limit ?? 50, 200)),
    },
  };

  const result = await adapter.pollRemoteDrift(cursor);
  const nextConfig = normalizeContaAzulConnectionConfig({
    ...config,
    polling: {
      ...config.polling,
      driftLastCheckedAt:
        result.cursor.lastRemoteUpdatedAt ?? config.polling.driftLastCheckedAt,
    },
  });

  await orgDb(params.organizationId).transaction(async (o) => {
    await o
      .update(integrationConnection)
      .set({
        config: nextConfig,
        updatedAt: new Date(),
      })
      .where(eq(integrationConnection.id, record.connection.id));

    await upsertIntegrationCursor(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        cursor: result.cursor,
      },
      o,
    );

    await writeIntegrationEvent(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        level: result.warnings.length > 0 ? "warning" : "info",
        event: contaAzulPollEvents("driftChecks").completed,
        content: {
          key: "poll_completed",
          provider: "conta_azul",
          poll: "driftChecks",
          processedCount: result.processedCount,
          updatedCount: result.updatedCount,
          warningCount: result.warnings.length,
        },
        details: {
          processedCount: result.processedCount,
          updatedCount: result.updatedCount,
          warnings: result.warnings,
        },
      },
      o,
    );
  });

  return result;
}

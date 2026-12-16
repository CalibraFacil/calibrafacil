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
import {
  CONTA_AZUL_PAYABLES_CURSOR_TYPE,
  contaAzulPollEvents,
} from "./constants";
import { createContaAzulAdapterForRecord } from "./conta-azul-auth";
import { requireLabContaAzulIntegration } from "./integration-access";

export async function pollContaAzulPayableStatus(params: {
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
  if (!config.enabledTargets.payables) {
    throw new Error("Polling de contas a pagar da Conta Azul está desativado");
  }

  const storedCursor = await orgDb(params.organizationId).transaction((o) =>
    getIntegrationCursor(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        cursorType: CONTA_AZUL_PAYABLES_CURSOR_TYPE,
      },
      o,
    ),
  );
  const adapter = await createContaAzulAdapterForRecord({
    record,
    env: params.env,
  });
  if (!adapter.pollPayableStatus) {
    throw new Error(
      "Provider Conta Azul sem suporte a polling de contas a pagar",
    );
  }

  const cursor: IntegrationSyncCursor = {
    cursorType: CONTA_AZUL_PAYABLES_CURSOR_TYPE,
    lastRemoteUpdatedAt:
      storedCursor?.lastRemoteUpdatedAt?.toISOString() ??
      config.polling.payablesLastRemoteUpdatedAt,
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

  const result = await adapter.pollPayableStatus(cursor);
  const nextConfig = normalizeContaAzulConnectionConfig({
    ...config,
    polling: {
      ...config.polling,
      payablesLastRemoteUpdatedAt:
        result.cursor.lastRemoteUpdatedAt ??
        config.polling.payablesLastRemoteUpdatedAt,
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
        event: contaAzulPollEvents("payables").completed,
        content: {
          key: "poll_completed",
          provider: "conta_azul",
          poll: "payables",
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

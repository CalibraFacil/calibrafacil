import { orgDb } from "../../../lib/org-db";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  integrationConnection,
  integrationEventLog,
  integrationSyncRun,
  organizationEventLog,
  organizationIntegration,
} from "@calibra-facil/db/schema";
import {
  normalizeFinancialErpConnectionConfig,
  type IntegrationSyncTarget,
} from "@calibra-facil/shared";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { INTEGRATION_SYNC_RUN_MACHINE } from "@calibra-facil/schemas/machines";
import { type GenericConnectionRecord } from "./types";
import type {
  IntegrationEventContent,
  IntegrationFailure,
} from "@calibra-facil/contracts/integration-events";

async function selectIntegrationsWithConnection(
  o: OrgDb,
  where: SQL | undefined,
  limit?: number,
) {
  const query = o
    .select({
      integration: organizationIntegration,
      connection: integrationConnection,
    })
    .from(organizationIntegration)
    .leftJoin(
      integrationConnection,
      eq(integrationConnection.integrationId, organizationIntegration.id),
    )
    .where(where)
    .orderBy(desc(organizationIntegration.createdAt));
  const rows = await (limit === undefined ? query : query.limit(limit));
  return rows.map((row) => ({
    ...row.integration,
    connection: row.connection,
  }));
}

export async function listOrganizationIntegrations(
  organizationId: string,
  executor: OrgDb,
) {
  return selectIntegrationsWithConnection(
    executor,
    eq(organizationIntegration.organizationId, organizationId),
  );
}

export async function getIntegrationRecord(
  organizationId: string,
  integrationId: string,
  executor: OrgDb,
): Promise<GenericConnectionRecord | null> {
  const [integration] = await selectIntegrationsWithConnection(
    executor,
    and(
      eq(organizationIntegration.id, integrationId),
      eq(organizationIntegration.organizationId, organizationId),
    ),
    1,
  );

  if (!integration?.connection) {
    return null;
  }

  return {
    integration,
    connection: {
      ...integration.connection,
      config: normalizeFinancialErpConnectionConfig(
        integration.provider,
        integration.connection.config,
      ),
    },
  };
}

export async function writeIntegrationEvent(
  params: {
    integrationId: string;
    organizationId: string;
    runId?: string | null;
    level: "info" | "warning" | "error";
    event: string;
    content: IntegrationEventContent;
    details?: Record<string, unknown> | null;
  },
  executor: OrgDb,
) {
  await executor.insert(integrationEventLog).values({
    integrationId: params.integrationId,
    organizationId: params.organizationId,
    runId: params.runId ?? null,
    level: params.level,
    event: params.event,
    content: params.content,
    details: params.details ?? null,
  });
}

export async function markContaAzulReconnectRequired(
  params: {
    integrationId: string;
    organizationId: string;
    failure: IntegrationFailure;
    details?: Record<string, unknown> | null;
  },
  executor: OrgDb,
) {
  await executor
    .update(organizationIntegration)
    .set({
      status: "ACTION_REQUIRED",
      lastValidationFailure: params.failure,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(organizationIntegration.id, params.integrationId),
        eq(organizationIntegration.organizationId, params.organizationId),
      ),
    );
  await writeIntegrationEvent(
    {
      integrationId: params.integrationId,
      organizationId: params.organizationId,
      level: "error",
      event: "integration.conta_azul.reconnect_required",
      content: {
        key: "action_required",
        provider: "conta_azul",
        failure: params.failure,
      },
      details: {
        provider: "conta_azul",
        ...params.details,
      },
    },
    executor,
  );
}

export async function writeOrganizationIntegrationEvent(
  params: {
    organizationId: string;
    actorUserId: string;
    actorMemberId?: string | null;
    action: string;
    entityId: string;
    details?: Record<string, unknown> | null;
  },
  executor: OrgDb,
) {
  await executor.insert(organizationEventLog).values({
    organizationId: params.organizationId,
    actorUserId: params.actorUserId,
    actorMemberId: params.actorMemberId ?? null,
    action: params.action,
    entityType: "integration",
    entityId: params.entityId,
    details: params.details ?? null,
  });
}

export async function failIntegrationSyncRun(params: {
  integrationId: string;
  organizationId: string;
  runId: string;
  target: IntegrationSyncTarget;
  failure: IntegrationFailure;
  details?: Record<string, unknown> | null;
}) {
  await orgDb(params.organizationId).transaction(async (o) => {
    await o
      .update(integrationSyncRun)
      .set({
        status: "FAILED",
        failure: params.failure,
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrationSyncRun.id, params.runId),
          inArray(
            integrationSyncRun.status,
            INTEGRATION_SYNC_RUN_MACHINE.allowedFrom("fail"),
          ),
        ),
      );

    await writeIntegrationEvent(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        runId: params.runId,
        level: "error",
        event: "sync.failed",
        content: {
          key: "sync_failed",
          target: params.target,
          failure: params.failure,
        },
        details: {
          target: params.target,
          ...params.details,
        },
      },
      o,
    );
  });
}

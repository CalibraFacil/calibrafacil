import { Client } from "pg";
import { normalizeGenericFinancialErpConfig } from "@calibra-facil/shared";
import { INTEGRATION_SYNC_RUN_MACHINE } from "@calibra-facil/schemas/machines";
import type {
  GenericFinancialErpConnectionConfig,
  IntegrationSyncStatus,
} from "@calibra-facil/shared";
import type {
  IntegrationEventContent,
  IntegrationFailure,
} from "@calibra-facil/contracts/integration-events";
import { toIso } from "./helpers.js";

export async function insertEvent(
  client: Client,
  params: {
    integrationId: string;
    organizationId: string;
    runId?: string | null;
    level: "info" | "warning" | "error";
    event: string;
    content: IntegrationEventContent;
    details?: Record<string, unknown> | null;
  },
) {
  await client.query(
    `
        INSERT INTO integration_event_log
          (integration_id, organization_id, run_id, level, event, content, details)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
        `,
    [
      params.integrationId,
      params.organizationId,
      params.runId ?? null,
      params.level,
      params.event,
      JSON.stringify(params.content),
      params.details ? JSON.stringify(params.details) : null,
    ],
  );
}

export async function updateRun(
  client: Client,
  params: {
    runId: string;
    command: "start" | "finish" | "fail";
    status: IntegrationSyncStatus;
    processedCount?: number;
    successCount?: number;
    errorCount?: number;
    failure?: IntegrationFailure | null;
    summary?: Record<string, unknown> | null;
    startedAt?: Date;
    finishedAt?: Date;
  },
) {
  const from = INTEGRATION_SYNC_RUN_MACHINE.allowedFrom(params.command);
  if (
    !from.some((state) =>
      INTEGRATION_SYNC_RUN_MACHINE.canTransition(
        state,
        params.command,
        params.status,
      ),
    )
  ) {
    throw new Error(
      `integration sync run: ${params.command} never lands in ${params.status}`,
    );
  }
  const result = await client.query(
    `
        UPDATE integration_sync_run
        SET
          status = $2,
          processed_count = COALESCE($3, processed_count),
          success_count = COALESCE($4, success_count),
          error_count = COALESCE($5, error_count),
          failure = COALESCE($6::jsonb, failure),
          summary = COALESCE($7::jsonb, summary),
          started_at = COALESCE($8, started_at),
          finished_at = COALESCE($9, finished_at),
          updated_at = NOW()
        WHERE id = $1 AND status = ANY($10::text[])
        `,
    [
      params.runId,
      params.status,
      params.processedCount ?? null,
      params.successCount ?? null,
      params.errorCount ?? null,
      params.failure ? JSON.stringify(params.failure) : null,
      params.summary ? JSON.stringify(params.summary) : null,
      params.startedAt ?? null,
      params.finishedAt ?? null,
      from,
    ],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function updateIntegrationConfig(
  client: Client,
  params: {
    integrationId: string;
    config: GenericFinancialErpConnectionConfig;
  },
) {
  await client.query(
    `
        UPDATE integration_connection
        SET config = $2::jsonb,
            updated_at = NOW()
        WHERE integration_id = $1
        `,
    [params.integrationId, JSON.stringify(params.config)],
  );
}

export async function fetchRuntime(
  client: Client,
  integrationId: string,
  organizationId: string,
): Promise<{
  config: GenericFinancialErpConnectionConfig;
  encryptedSecret: string;
  secretIv: string;
  status: "ACTIVE" | "DISABLED";
  unitId: number | null;
  lastValidatedAt: string | null;
  validationFailed: boolean;
} | null> {
  const result = await client.query(
    `
        SELECT
          ic.config,
          ic.encrypted_secret,
          ic.secret_iv,
          oi.status,
          oi.unit_id,
          oi.last_validated_at,
          oi.last_validation_failure IS NOT NULL AS validation_failed
        FROM organization_integration oi
        INNER JOIN integration_connection ic ON ic.integration_id = oi.id
        WHERE oi.id = $1
          AND oi.organization_id = $2
          AND oi.provider = 'generic_http'
        LIMIT 1
        `,
    [integrationId, organizationId],
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  return {
    config: normalizeGenericFinancialErpConfig(row.config),
    encryptedSecret: row.encrypted_secret,
    secretIv: row.secret_iv,
    status: row.status,
    unitId: typeof row.unit_id === "number" ? row.unit_id : null,
    lastValidatedAt: toIso(row.last_validated_at),
    validationFailed: row.validation_failed === true,
  };
}

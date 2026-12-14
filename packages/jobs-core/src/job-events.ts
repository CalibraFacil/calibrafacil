import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import {
  appendJobEvent,
  type JobEventActor,
} from "@calibra-facil/db/job-events";
import {
  allowedFrom,
  requireTargetOf,
} from "@calibra-facil/schemas/job-transitions";
import { log } from "./log";
import { errorMessage } from "@calibra-facil/shared/telemetry";

async function inTransaction<T>(
  client: Client,
  operation: () => Promise<T>,
): Promise<T> {
  await client.query("BEGIN");
  try {
    const result = await operation();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      log.error("[worker] ROLLBACK failed:", { error: rollbackError });
    });
    throw error;
  }
}

export function inOrganizationTransaction<T>(
  client: Client,
  organizationId: string,
  operation: () => Promise<T>,
): Promise<T> {
  return inTransaction(client, async () => {
    await client.query(
      "select set_config('calibra.organization_id', $1, true)",
      [organizationId],
    );
    return operation();
  });
}

export function jobEventTransaction(client: Client) {
  return drizzle(client);
}

export function workerJobActor(userId: string): JobEventActor {
  return { kind: "system", source: "worker", onBehalfOf: userId };
}

export function jobOrganizationOf(
  rows: ReadonlyArray<{ organization_id?: unknown }>,
  jobId: number,
): string {
  const organizationId = rows[0]?.organization_id;
  if (typeof organizationId !== "string" || organizationId.length === 0) {
    throw new Error(
      `Job ${jobId} has no organization_id to write its audit row`,
    );
  }
  return organizationId;
}

export async function setJobError(
  client: Client,
  organizationId: string,
  jobId: number,
  error: string,
  userId: string,
): Promise<void> {
  const now = new Date();
  const renderingStatus = "GENERATING_PDF";
  const failedStatus = requireTargetOf(renderingStatus, "fail_render");

  await inOrganizationTransaction(client, organizationId, async () => {
    const updated = await client.query<{ id: number; organization_id: string }>(
      `
      UPDATE calibration_job
      SET
        status = $5,
        rejection_reason = $2,
        rejected_by = $3,
        rejected_at = $4,
        updated_at = $4
      WHERE id = $1 AND status = ANY($6::text[])
      RETURNING id, organization_id
      `,
      [
        jobId,
        `Erro ao gerar certificado: ${error}`,
        userId,
        now,
        failedStatus,
        allowedFrom("fail_render"),
      ],
    );
    if (updated.rows.length === 0) {
      log.warn(
        `[JOB ${jobId}] Not marking ${failedStatus}: job is no longer GENERATING_PDF (error was: ${errorMessage(error)})`,
      );
      return;
    }

    await appendJobEvent(jobEventTransaction(client), {
      action: "certificate_error",
      organizationId: jobOrganizationOf(updated.rows, jobId),
      jobId,
      actor: workerJobActor(userId),
      performedAt: now,
      reason: error,
      changes: { status: { old: renderingStatus, new: failedStatus } },
    });
  });
}

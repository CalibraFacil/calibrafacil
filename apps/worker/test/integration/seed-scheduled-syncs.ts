import { db } from "@calibra-facil/db";
import {
  organizationIntegration,
  integrationConnection,
  integrationSyncRun,
} from "@calibra-facil/db/schema";
import { encryptPassword } from "@calibra-facil/signing";
import { normalizeGenericFinancialErpConfig } from "@calibra-facil/shared";
import type {
  IntegrationScheduleFrequency,
  IntegrationSyncStatus,
  IntegrationSyncTarget,
} from "@calibra-facil/shared";
import { TEST_INTEGRATIONS_MASTER_KEY } from "./env";
import { withStatusRepair } from "./state-fixtures";

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

export type ScheduleSpec = {
  target: IntegrationSyncTarget;
  mode: "scheduled" | "manual_only" | "disabled";
  frequency?: IntegrationScheduleFrequency;
  nextScheduledRunAt: string | null;
};

export async function seedScheduledIntegration(params: {
  integrationId: string;
  organizationId: string;
  createdBy: string;
  schedules: ScheduleSpec[];
  baseUrl?: string;
}): Promise<{ integrationId: string }> {
  const baseUrl = params.baseUrl ?? "https://erp.example.test";

  const scheduleConfig: Partial<
    Record<
      IntegrationSyncTarget,
      {
        mode: ScheduleSpec["mode"];
        frequency: IntegrationScheduleFrequency;
        nextScheduledRunAt: string | null;
        lastScheduledRunAt: string | null;
      }
    >
  > = {};
  for (const spec of params.schedules) {
    scheduleConfig[spec.target] = {
      mode: spec.mode,
      frequency: spec.frequency ?? "daily",
      nextScheduledRunAt: spec.nextScheduledRunAt,
      lastScheduledRunAt: null,
    };
  }

  const config = normalizeGenericFinancialErpConfig({
    baseUrl,
    schedules: scheduleConfig,
  });

  const { encryptedPassword, iv } = encryptPassword(
    "test-bearer-secret",
    TEST_INTEGRATIONS_MASTER_KEY,
  );

  await withStatusRepair((tx) =>
    tx.insert(organizationIntegration).values({
      id: params.integrationId,
      organizationId: params.organizationId,
      type: "financial_erp",
      provider: "generic_http",
      name: "ERP Agendado de Teste",
      status: "ACTIVE",
      createdBy: params.createdBy,
      lastValidatedAt: EPOCH,
      lastValidationFailure: null,
      createdAt: EPOCH,
    }),
  );

  await db.insert(integrationConnection).values({
    id: `conn-${params.integrationId}`,
    integrationId: params.integrationId,
    organizationId: params.organizationId,
    credentialType: "bearer",
    config,
    encryptedSecret: encryptedPassword,
    secretIv: iv,
    createdBy: params.createdBy,
    createdAt: EPOCH,
  });

  return { integrationId: params.integrationId };
}

export async function seedSyncRunWithStatus(params: {
  runId: string;
  integrationId: string;
  organizationId: string;
  target: IntegrationSyncTarget;
  status: IntegrationSyncStatus;
}): Promise<{ runId: string }> {
  await withStatusRepair((tx) =>
    tx.insert(integrationSyncRun).values({
      id: params.runId,
      integrationId: params.integrationId,
      organizationId: params.organizationId,
      trigger: "scheduled",
      target: params.target,
      status: params.status,
      createdAt: EPOCH,
    }),
  );
  return { runId: params.runId };
}

export function pastIso(): string {
  return new Date("2020-01-01T00:00:00.000Z").toISOString();
}

export function futureIso(): string {
  return new Date("2999-01-01T00:00:00.000Z").toISOString();
}

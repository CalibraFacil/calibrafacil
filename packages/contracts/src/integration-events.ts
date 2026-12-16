import {
  INTEGRATION_DEPENDENCY_WARNING_CODES,
  INTEGRATION_PROVIDERS,
  INTEGRATION_SCHEDULE_FREQUENCIES,
  INTEGRATION_SYNC_TARGETS,
} from "@calibra-facil/shared";
import { z } from "zod";

export const INTEGRATION_FAILURE_CODES = [
  "credentials_refused",
  "reconnect_required",
  "oauth_refresh_failed",
  "oauth_app_missing",
  "oauth_app_changed",
  "rate_limited",
  "temporarily_blocked",
  "repeated_call",
  "api_not_enabled",
  "not_found",
  "duplicate",
  "rejected",
  "interrupted",
  "unavailable",
  "invalid_response",
  "customer_not_synced",
  "supplier_not_synced",
  "record_incomplete",
  "target_disabled",
  "target_unsupported",
  "mapping_invalid",
  "currency_unsupported",
  "queue_unavailable",
  "unexpected",
] as const;
export type IntegrationFailureCode = (typeof INTEGRATION_FAILURE_CODES)[number];

export const INTEGRATION_POLL_KINDS = [
  "paymentStatusPolling",
  "payables",
  "fiscalDocuments",
  "protocols",
  "driftChecks",
  "productStock",
] as const;
export type IntegrationPollKind = (typeof INTEGRATION_POLL_KINDS)[number];

export const PROVIDER_MESSAGE_MAX_LENGTH = 1000;

const provider = z.enum(INTEGRATION_PROVIDERS);
const target = z.enum(INTEGRATION_SYNC_TARGETS);
const poll = z.enum(INTEGRATION_POLL_KINDS);
const count = z.number().int();

export const integrationFailureSchema = z.discriminatedUnion("code", [
  z.object({
    code: z.enum(INTEGRATION_FAILURE_CODES),
    httpStatus: z.number().int().nullable(),
    providerCode: z.string().nullable(),
    providerMessage: z.string().max(PROVIDER_MESSAGE_MAX_LENGTH).nullable(),
  }),
  z.object({
    code: z.literal("blocked"),
    warning: z.enum(INTEGRATION_DEPENDENCY_WARNING_CODES).nullable(),
  }),
]);
export type IntegrationFailure = z.infer<typeof integrationFailureSchema>;

function event<K extends string, S extends z.ZodRawShape>(key: K, shape: S) {
  return z.object({ key: z.literal(key), ...shape });
}

export const integrationEventContentSchema = z.discriminatedUnion("key", [
  event("integration_created", { provider }),
  event("integration_updated", {}),
  event("integration_enabled", {}),
  event("integration_disabled", {}),
  event("integration_unit_changed", { unitName: z.string().nullable() }),
  event("connection_validated", { provider }),
  event("connection_validation_failed", {
    provider,
    failure: integrationFailureSchema,
  }),
  event("schedule_updated", {
    target,
    scheduled: z.boolean(),
    frequency: z.enum(INTEGRATION_SCHEDULE_FREQUENCIES).nullable(),
  }),
  event("provider_connected", {
    provider,
    companyName: z.string().nullable(),
  }),
  event("provider_disconnected", { provider }),
  event("provider_config_updated", { provider }),
  event("oauth_token_refreshed", { provider }),
  event("oauth_refresh_failed", {
    provider,
    failure: integrationFailureSchema,
  }),
  event("action_required", { provider, failure: integrationFailureSchema }),
  event("company_mismatch", {
    provider,
    accountTaxId: z.string().nullable(),
    units: z.array(
      z.object({ name: z.string(), taxId: z.string().nullable() }),
    ),
  }),
  event("sync_requested", {
    target,
    trigger: z.enum(["manual", "scheduled", "retry"]),
  }),
  event("sync_completed", {
    target,
    processedCount: count,
    successCount: count,
    errorCount: count,
  }),
  event("sync_record_failed", {
    target,
    recordId: z.string(),
    failure: integrationFailureSchema,
  }),
  event("sync_blocked", {
    target,
    warning: z.enum(INTEGRATION_DEPENDENCY_WARNING_CODES).nullable(),
  }),
  event("sync_failed", { target, failure: integrationFailureSchema }),
  event("poll_started", { provider, poll }),
  event("poll_completed", {
    provider,
    poll,
    processedCount: count,
    updatedCount: count,
    warningCount: count,
  }),
  event("poll_failed", { provider, poll, failure: integrationFailureSchema }),
  event("poll_skipped", {
    provider,
    poll,
    reason: z.enum(["disabled", "running"]),
  }),
  event("mdfe_link_completed", { provider, accessKeyCount: count }),
  event("mdfe_link_failed", { provider, failure: integrationFailureSchema }),
  event("stock_adjustment_sent", { provider, quantity: z.number() }),
  event("customer_sent_before_billing", { provider }),
  event("document_exported", { provider, documentNumber: z.string() }),
  event("document_export_failed", {
    provider,
    documentNumber: z.string(),
    failure: integrationFailureSchema,
  }),
]);
export type IntegrationEventContent = z.infer<
  typeof integrationEventContentSchema
>;
export type IntegrationEventKey = IntegrationEventContent["key"];

export function integrationEventFailure(
  content: IntegrationEventContent,
): IntegrationFailure | null {
  return "failure" in content ? content.failure : null;
}

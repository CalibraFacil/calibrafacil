import { flushWorkerErrorReporter, reportWorkerError } from "./observability";
import { processSpcRecompute } from "./spc-recompute";
import { processEmailDomainHealth } from "./email-domain-health";
import { processInstrumentCatalogSync } from "./instrument-catalog-sync";
import { processRetentionSweep } from "./retention-sweep";
import { processMethodMonteCarloValidation } from "./method-monte-carlo.js";
import { processIntegrationSync } from "./integrations.js";
import {
  backgroundJobType,
  type BackgroundJobMessage,
} from "@calibra-facil/schemas";
import { type DeliveryAttempt, type Env } from "./runtime-types.js";
import { processAuditPackJob } from "./audit-pack.js";
import { processWebhookDelivery } from "./webhook-delivery.js";
import { processNfseIssue } from "./nfse-issue.js";
import { processNfseDanfse } from "./nfse-danfse.js";
import { processDocumentMessage } from "./document-messages.js";
import {
  processAssetOotNotification,
  processNotification,
} from "./approval-notifications.js";

export async function processBackgroundJob(
  env: Env,
  message: BackgroundJobMessage,
  delivery?: DeliveryAttempt,
) {
  try {
    await processBackgroundJobUnreported(env, message, delivery);
  } catch (error) {
    reportWorkerError(error, { jobType: backgroundJobType(message) });
    await flushWorkerErrorReporter();
    throw error;
  }
}

async function processBackgroundJobUnreported(
  env: Env,
  message: BackgroundJobMessage,
  delivery?: DeliveryAttempt,
) {
  switch (message.type) {
    case "AUDIT_PACK":
      return processAuditPackJob(env, message);
    case "NOTIFICATION":
      return processNotification(message);
    case "ASSET_OOT_NOTIFICATION":
      return processAssetOotNotification(message);
    case "INTEGRATION_SYNC":
      return processIntegrationSync(env, message);
    case "WEBHOOK_DELIVERY":
      return processWebhookDelivery(env, message, delivery);
    case "NFSE_ISSUE":
      return processNfseIssue(env, message, delivery);
    case "NFSE_DANFSE":
      return processNfseDanfse(env, message);
    case "SPC_RECOMPUTE":
      return processSpcRecompute();
    case "EMAIL_DOMAIN_HEALTH":
      return processEmailDomainHealth();
    case "INSTRUMENT_CATALOG_SYNC":
      return processInstrumentCatalogSync();
    case "RETENTION_SWEEP":
      return processRetentionSweep();
    case "METHOD_MONTE_CARLO_VALIDATION":
      return processMethodMonteCarloValidation(message);
    case undefined:
    case "CERTIFICATE":
    case "LABEL":
    case "SERVICE_ORDER_INTAKE_DOCUMENT":
    case "SERVICE_ORDER_TAG":
    case "SERVICE_ORDER_QUOTE":
    case "SERVICE_ORDER_DELIVERY_RECEIPT":
    case "OOT_NOTIFICATION":
      return processDocumentMessage(env, message, delivery);
    default:
      return assertNever(message);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled background job ${JSON.stringify(value)}`);
}

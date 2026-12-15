import { createRouter } from "../../../server/router";
import type { AuthVariables } from "../../../middleware/permission";
import { financeAccessRouter } from "./access";
import { financeCurrencyRouter } from "./currency";
import { financeOverviewRouter } from "./overview";
import { financeContractsRouter } from "./contracts";
import { financeDocumentsRouter } from "./documents";
import { financeEInvoiceRouter } from "./einvoice";
import {
  financeCreditNoteDeliveryRouter,
  financeDocumentDeliveryRouter,
} from "./einvoice-delivery";
import {
  financeCreditNotesRouter,
  financeDocumentCreditRouter,
} from "./credit-notes";
import { financeInstallmentsRouter, financeReceiptsRouter } from "./receipts";
import { financeErpRouter } from "./erp";
import { financeBillingReadinessRouter } from "./billing-readiness";
import { financeTimelineRouter } from "./timeline";
import {
  financeCertificateReleaseRouter,
  settingsCertificateReleasePolicyRouter,
} from "./certificate-release";
import { financeAutomaticSendRouter } from "./automatic-send";
import { financeOperationsToCashRouter } from "./operations-to-cash";
import { financeRevenueLeakageRouter } from "./revenue-leakage";
import { financeCashForecastRouter } from "./cash-forecast";
import { financeMarginDashboardsRouter } from "./margin-dashboards";
import { financeNfseRouter } from "./nfse";
import { financeTaxSettingsRouter } from "./tax-settings";

export const financeRouter = createRouter<{ Variables: AuthVariables }>()
  .route("/access", financeAccessRouter)
  .route("/currency", financeCurrencyRouter)
  .route("/overview", financeOverviewRouter)
  .route("/contracts", financeContractsRouter)
  .route("/documents", financeEInvoiceRouter)
  .route("/documents", financeDocumentDeliveryRouter)
  .route("/documents", financeDocumentCreditRouter)
  .route("/documents", financeDocumentsRouter)
  .route("/credit-notes", financeCreditNoteDeliveryRouter)
  .route("/credit-notes", financeCreditNotesRouter)
  .route("/installments", financeInstallmentsRouter)
  .route("/receipts", financeReceiptsRouter)
  .route("/billing-readiness", financeBillingReadinessRouter)
  .route("/certificate-releases", financeCertificateReleaseRouter)
  .route(
    "/certificate-release-policies",
    settingsCertificateReleasePolicyRouter,
  )
  .route("/automatic-send-rules", financeAutomaticSendRouter)
  .route("/operations-to-cash", financeOperationsToCashRouter)
  .route("/revenue-leakage", financeRevenueLeakageRouter)
  .route("/cash-forecast", financeCashForecastRouter)
  .route("/margin-dashboards", financeMarginDashboardsRouter)
  .route("/nfse", financeNfseRouter)
  .route("/tax-settings", financeTaxSettingsRouter)
  .route("/", financeTimelineRouter)
  .route("/erp", financeErpRouter);

export { integrationsRouter } from "./integrations";
export { omieIntegrationsRouter } from "./integrations-omie";
export {
  accountingOAuthCallbackRouter,
  einvoiceDeliveryRouter,
  einvoiceDeliveryWebhookRouter,
} from "./einvoice-delivery";

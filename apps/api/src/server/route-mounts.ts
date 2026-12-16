import type { Hono } from "hono";
import {
  accreditedScopeRouter,
  authorizedSignatoriesRouter,
  capaRouter,
  proficiencyTestsRouter,
  spcRouter,
  competencesRouter,
  environmentalLimitsRouter,
  nonConformancesRouter,
  trainingRecordsRouter,
} from "../domains/quality/routes";
import {
  apiKeysRouter,
  listViewsRouter,
  onboardingRouter,
  invitationsRouter,
  labSetupRouter,
  organizationLifecycleRouter,
  organizationProfileRouter,
  accreditationsRouter,
  certificateLanguageRouter,
  legalMetrologyAuthorizationsRouter,
  organizationMediaRouter,
  emailDomainsRouter,
  portalDomainsRouter,
  profileMediaRouter,
  sessionsRouter,
  signingRouter,
  ssoRouter,
  unitsRouter,
  magicLinkRouter,
} from "../domains/org/routes";
import {
  assetTypesRouter,
  assetsRouter,
  instrumentCatalogRouter,
  legalMetrologyRegulationsRouter,
  assetModelApprovalsRouter,
} from "../domains/assets/routes";
import {
  calibrationRequestsRouter,
  visitJobsRouter,
  visitRescheduleRequestsRouter,
  visitsRouter,
} from "../domains/visits/routes";
import {
  certificateNumberingRouter,
  jobsRouter,
  ootAckRouter,
} from "../domains/jobs/routes";
import {
  customerContactsRouter,
  customerGroupsRouter,
  customersRouter,
  customerTaxExemptionsRouter,
} from "../domains/customers/routes";
import {
  dataSubjectRequestsRouter,
  legalHoldsRouter,
  privacySettingsRouter,
} from "../domains/privacy/routes";
import { dashboardRouter, reportsRouter } from "../domains/reports/routes";
import { navCountsRouter } from "../domains/shell/routes";
import {
  accountingOAuthCallbackRouter,
  einvoiceDeliveryRouter,
  einvoiceDeliveryWebhookRouter,
  financeRouter,
  integrationsRouter,
  omieIntegrationsRouter,
} from "../domains/finance/routes";
import { runApiHealthCheck } from "./health";
import { methodsRouter } from "../domains/methods/routes";
import { recordCommentsRouter } from "../domains/records/routes";
import { marksRouter } from "../domains/marks/routes";
import {
  notificationsRouter,
  webhooksRouter,
} from "../domains/notifications/routes";
import {
  portalInvitationsRouter,
  portalNotificationsRouter,
  portalRequestsRouter,
  portalVisitsRouter,
  portalRouter,
} from "../domains/portal/routes";
import {
  publicApiRouter,
  publicApiV2DocsRouter,
  publicApiV2Router,
} from "../domains/public-api/routes";
import {
  portalServiceOrdersRouter,
  publicServiceOrderAccessRouter,
  serviceOrdersRouter,
} from "../domains/service-orders/routes";
import { materialsRouter, servicesRouter } from "../domains/catalog/routes";
import { standardsRouter } from "../domains/standards/routes";
import { syncRouter } from "../domains/sync/routes";
import { verifyRouter } from "../domains/verify/routes";
import type { Env } from "./env";

import { readCronSuccesses, readHealthAlerts } from "./health-alerts";
import {
  metricsAuthorized,
  readQueueForMetrics,
  renderMetrics,
} from "./observability";
export function mountApiRoutes(
  app: Hono<{ Bindings: Env }>,
): Hono<{ Bindings: Env }> {
  return app
    .get("/", (c) =>
      c.json({
        name: "CalibraFácil API",
        status: "ok",
      }),
    )
    .get("/api", (c) =>
      c.json({
        name: "CalibraFácil API",
        status: "ok",
      }),
    )
    .get("/api/health", async (c) => {
      const report = await runApiHealthCheck({ ...c.env });
      if (report.status !== "ok") return c.json(report, 503);
      const alerts = await readHealthAlerts().catch(() => null);
      return c.json({
        ...report,
        status: alerts && !alerts.ok ? "degraded" : "ok",
        alerts,
      });
    })
    .get("/api/health/alerts", async (c) => {
      const alerts = await readHealthAlerts();
      return c.json(alerts, alerts.ok ? 200 : 503);
    })
    .get("/api/metrics", async (c) => {
      if (!metricsAuthorized(c)) return c.notFound();
      const [queue, crons] = await Promise.all([
        readQueueForMetrics(),
        readCronSuccesses(),
      ]);
      return c.text(renderMetrics({ queue, crons, now: new Date() }), 200, {
        "Content-Type": "text/plain; version=0.0.4",
      });
    })
    .route("/api/customers", customerContactsRouter)
    .route("/api/customers", customerTaxExemptionsRouter)
    .route("/api/customers", customersRouter)
    .route("/api/customer-groups", customerGroupsRouter)
    .route("/api/invitations", invitationsRouter)
    .route("/api/lab-setup", labSetupRouter)
    .route("/api/portal/invitations", portalInvitationsRouter)
    .route("/api/portal", portalRouter)
    .route("/api/portal/notifications", portalNotificationsRouter)
    .route("/api/portal/requests", portalRequestsRouter)
    .route("/api/portal/visits", portalVisitsRouter)
    .route("/api/portal/service-orders", portalServiceOrdersRouter)
    .route("/api/assets", assetModelApprovalsRouter)
    .route("/api/assets", assetsRouter)
    .route("/api/asset-types", assetTypesRouter)
    .route("/api/legal-metrology-regulations", legalMetrologyRegulationsRouter)
    .route("/api/instrument-catalog", instrumentCatalogRouter)
    .route("/api/methods", methodsRouter)
    .route("/api/services", servicesRouter)
    .route("/api/materials", materialsRouter)
    .route("/api/standards", standardsRouter)
    .route("/api/jobs", jobsRouter)
    .route("/api/service-orders", serviceOrdersRouter)
    .route("/api/calibration-requests", calibrationRequestsRouter)
    .route("/api/visits", visitsRouter)
    .route("/api/visits", visitJobsRouter)
    .route("/api/visits", visitRescheduleRequestsRouter)
    .route("/api/verify", verifyRouter)
    .route("/api/magic-link", magicLinkRouter)
    .route("/api/dashboard", dashboardRouter)
    .route("/api/dashboard", navCountsRouter)
    .route("/api/reports", reportsRouter)
    .route("/api/onboarding", onboardingRouter)
    .route("/api/finance", financeRouter)
    .route("/api/webhooks", webhooksRouter)
    .route("/api/notifications", notificationsRouter)
    .route("/api/signing", signingRouter)
    .route("/api/nc", nonConformancesRouter)
    .route("/api/capa", capaRouter)
    .route("/api/proficiency-tests", proficiencyTestsRouter)
    .route("/api/spc", spcRouter)
    .route("/api/environmental-limits", environmentalLimitsRouter)
    .route("/api/accredited-scope", accreditedScopeRouter)
    .route("/api/authorized-signatories", authorizedSignatoriesRouter)
    .route("/api/competences", competencesRouter)
    .route("/api/training-records", trainingRecordsRouter)
    .route("/api/sessions", sessionsRouter)
    .route("/api/sso", ssoRouter)
    .route("/api/api-keys", apiKeysRouter)
    .route("/api/list-views", listViewsRouter)
    .route("/api/records", recordCommentsRouter)
    .route("/api/marks", marksRouter)
    .route("/api/portal-domains", portalDomainsRouter)
    .route("/api/email-domains", emailDomainsRouter)
    .route("/api/certificate-numbering", certificateNumberingRouter)
    .route("/api/certificate-language", certificateLanguageRouter)
    .route(
      "/api/legal-metrology/authorizations",
      legalMetrologyAuthorizationsRouter,
    )
    .route("/api/privacy", privacySettingsRouter)
    .route("/api/privacy", legalHoldsRouter)
    .route("/api/privacy", dataSubjectRequestsRouter)
    .route("/api/units", unitsRouter)
    .route("/api/integrations", integrationsRouter)
    .route("/api/integrations", omieIntegrationsRouter)
    .route("/api/einvoice-delivery/webhooks", einvoiceDeliveryWebhookRouter)
    .route("/api/einvoice-delivery/oauth", accountingOAuthCallbackRouter)
    .route("/api/einvoice-delivery", einvoiceDeliveryRouter)
    .route("/api/sync", syncRouter)
    .route("/api/organization", organizationLifecycleRouter)
    .route("/api/organization", organizationProfileRouter)
    .route("/api/organization", accreditationsRouter)
    .route("/api/organization-media", organizationMediaRouter)
    .route("/api/profile-media", profileMediaRouter)
    .route("/api/public/oot-ack", ootAckRouter)
    .route("/api/public/service-order-access", publicServiceOrderAccessRouter)
    .route("/api/public/v1", publicApiRouter)
    .route("/api/public/v2", publicApiV2DocsRouter)
    .route("/api/public/v2", publicApiV2Router);
}

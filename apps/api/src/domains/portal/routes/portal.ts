import { createRouter } from "../../../server/router";
import { mount } from "../../../lib/endpoint-mount";
import {
  requirePortalLabScope,
  resolvePortalLabScope,
} from "../portal-lab-scope";
import { organization } from "@calibra-facil/db/schema";
import { portalShellEndpoints } from "@calibra-facil/contracts";
import { eq } from "drizzle-orm";
import {
  requirePortalAuth,
  type AuthVariables,
} from "../../../middleware/permission";
import { type R2Env } from "../../../lib/storage";
import { listPortalClientOrganizations } from "../portal-customer-scope";
import { orgDb } from "../../../lib/org-db";
import { portalAssetsRouter } from "./portal-assets";
import { portalAuditPacksRouter } from "./portal-audit-packs";
import { portalCertificatesRouter } from "./portal-certificates";
import { portalDashboardRouter } from "./portal-dashboard";
import { portalOotNotificationsRouter } from "./portal-oot-notifications";
import { portalPreferencesRouter } from "./portal-preferences";
import { portalReliabilityRouter } from "./portal-reliability";

const PREFIX = "/api/portal";

export const portalRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: R2Env;
}>();

mount(portalRouter, PREFIX, portalShellEndpoints.branding, [], async (c) => {
  const portalLabScope = await resolvePortalLabScope(c);
  if (!portalLabScope.labOrganizationId) {
    return {
      name: null,
      logo: null,
    };
  }

  const [labOrganization] = await orgDb(portalLabScope.labOrganizationId)
    .select({ name: organization.name, logo: organization.logo })
    .from(organization)
    .where(eq(organization.id, portalLabScope.labOrganizationId))
    .limit(1);

  return {
    name: labOrganization?.name ?? null,
    logo: labOrganization?.logo ?? null,
  };
});

mount(
  portalRouter,
  PREFIX,
  portalShellEndpoints.organizations,
  [requirePortalAuth],
  async (c) => {
    const session = c.get("session");
    const portalLabScope = await requirePortalLabScope(c);

    const clientOrganizations = await listPortalClientOrganizations({
      userId: session.user.id,
      labScope: portalLabScope,
    });

    return clientOrganizations;
  },
);

portalRouter
  .route("/", portalAssetsRouter)
  .route("/", portalAuditPacksRouter)
  .route("/", portalCertificatesRouter)
  .route("/", portalDashboardRouter)
  .route("/", portalOotNotificationsRouter)
  .route("/", portalPreferencesRouter)
  .route("/", portalReliabilityRouter);

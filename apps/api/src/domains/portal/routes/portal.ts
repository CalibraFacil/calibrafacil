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
import {
  listPortalAccesses,
  resolveActivePortalAccess,
  setPortalSessionAccess,
} from "../../../lib/portal-access";
import { forbidden } from "../../../lib/domain-errors";
import { refreshPortalSessionCookie } from "../portal-session-cookie";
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
    const accesses = await listPortalAccesses({
      portalUserId: session.user.id,
      labScope: await requirePortalLabScope(c),
    });

    return accesses.map((access) => ({
      id: String(access.id),
      name: access.name,
      slug: `access-${access.id}`,
      logo: access.labLogo,
      type: "CLIENT",
      createdAt: access.createdAt.toISOString(),
      memberRole: "client_user",
      kind: access.kind,
      labTimeZone: access.labTimeZone,
    }));
  },
);

mount(
  portalRouter,
  PREFIX,
  portalShellEndpoints.accesses,
  [requirePortalAuth],
  async (c) => {
    const session = c.get("session");
    const accesses = await listPortalAccesses({
      portalUserId: session.user.id,
      labScope: await requirePortalLabScope(c),
    });
    const active = await resolveActivePortalAccess({
      portalUserId: session.user.id,
      preferredAccessId: session.session.activeAccessId ?? null,
      labScope: null,
    });

    return accesses.map((access) => ({
      id: access.id,
      name: access.name,
      kind: access.kind,
      labOrganizationId: access.labOrganizationId,
      labName: access.labName,
      labLogo: access.labLogo,
      labTimeZone: access.labTimeZone,
      active: access.id === active?.id,
    }));
  },
);

mount(
  portalRouter,
  PREFIX,
  portalShellEndpoints.setActiveAccess,
  [requirePortalAuth],
  async (c, { body }) => {
    const session = c.get("session");
    const access = await resolveActivePortalAccess({
      portalUserId: session.user.id,
      preferredAccessId: body.accessId,
      labScope: null,
    });
    if (!access || access.id !== body.accessId) {
      throw forbidden(
        "portal_access_required",
        "Esta conta não tem acesso a este cliente.",
      );
    }

    await setPortalSessionAccess(session.session.id, access.id);
    await refreshPortalSessionCookie(c);

    return { activeAccessId: access.id };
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

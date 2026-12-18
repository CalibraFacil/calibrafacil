import { beforeAll, describe, expect, it, vi } from "vitest";
import { truncateAll } from "../../test/integration/db";
import { asApplicationRole } from "../../test/integration/application-role";
import {
  seedLab,
  seedMagicLinkToken,
  seedMember,
  seedPortalAccess,
  seedPortalUser,
  seedUser,
  signInWithMagicLink,
  signInWithPortalMagicLink,
} from "../../test/integration/identity-fixtures";
import { createApiApp } from "../app";
import { db } from "@calibra-facil/db";
import { customer as customerTable } from "@calibra-facil/db/schema";
import { testMethodEngine } from "../../test/method-engine";

vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

const WEB = "http://localhost:5173";
const PORTAL = "http://localhost:5174";
const ENV = {
  NODE_ENV: "test",
  APP_URL: WEB,
  PORTAL_APP_URL: PORTAL,
  API_URL: "http://localhost:3000",
};

const PUBLIC_ROUTES = new Set([
  "GET /",
  "GET /api",
  "GET /api/health",
  "GET /api/health/alerts",
  "GET /api/metrics",
  "GET /api/invitations/:id",
  "POST /api/invitations/:id/request-setup-link",
  "GET /api/lab-setup/:token",
  "POST /api/lab-setup/:token/request-magic-link",
  "POST /api/lab-setup/:token/request-otp",
  "POST /api/lab-setup/:token/complete",
  "GET /api/verify/:token",
  "GET /api/verify/:token/signature",
  "POST /api/verify/:token/match",
  "GET /api/verify/:token/download",
  "GET /api/magic-link/preview",
  "GET /api/portal/branding",
  "GET /api/portal/privacy",
  "GET /api/portal/invitations/:id",
  "GET /api/sso/instance-provider",
  "POST /api/sso/start",
  "GET /api/integrations/conta-azul/oauth/callback",
  "GET /api/organization-media/logo/:key",
  "POST /api/webhooks/resend",
  "POST /api/einvoice-delivery/webhooks/:publicId/:token",
  "POST /api/einvoice-delivery/webhooks/quickbooks",
  "POST /api/einvoice-delivery/webhooks/xero",
  "GET /api/einvoice-delivery/oauth/:provider/callback",
  "GET /api/public/oot-ack/:token",
  "POST /api/public/oot-ack/:token",
  "POST /api/public/service-order-access/redeem-code",
  "GET /api/public/service-order-access/:token",
  "POST /api/public/service-order-access/:token/approve-quote",
  "POST /api/public/service-order-access/:token/reject-quote",
  "GET /api/v1/openapi",
  "GET /api/v1/reference",
]);

const AUTH_HANDLER_ROUTES = new Set([
  "GET /api/auth/lab/*",
  "POST /api/auth/lab/*",
  "GET /api/auth/portal/*",
  "POST /api/auth/portal/*",
]);

const EITHER_SURFACE_ROUTES = new Set([
  "GET /api/asset-types",
  "GET /api/asset-types/:id",
  "GET /api/legal-metrology-regulations",
  "POST /api/profile-media/avatar",
  "GET /api/profile-media/avatar",
  "DELETE /api/profile-media/avatar",
]);

type Surface = "lab" | "portal" | "either" | "api-key";

function surfaceOf(path: string, key: string): Surface {
  if (EITHER_SURFACE_ROUTES.has(key)) return "either";
  if (path.startsWith("/api/v1/")) return "api-key";
  if (path === "/api/portal" || path.startsWith("/api/portal/"))
    return "portal";
  return "lab";
}

type Route = { method: string; path: string; key: string; surface: Surface };

function mountedRoutes(): Route[] {
  const seen = new Map<string, Route>();
  for (const route of createApiApp({ methodEngine: testMethodEngine }).routes) {
    if (route.method === "ALL") continue;
    const key = `${route.method} ${route.path}`;
    if (seen.has(key)) continue;
    seen.set(key, {
      method: route.method,
      path: route.path,
      key,
      surface: surfaceOf(route.path, key),
    });
  }
  return [...seen.values()];
}

function concretePath(path: string): string {
  return path
    .replace(/:[A-Za-z]+\{[^}]*\.pdf\}/g, "1.pdf")
    .replace(/:[A-Za-z]+(\{[^}]*\})?/g, "1")
    .replace(/\*/g, "x");
}

function renameCookies(cookie: string, from: string, to: string): string {
  return cookie
    .split("; ")
    .map((part) => part.replace(`${from}.`, `${to}.`))
    .join("; ");
}

async function statusOf(
  app: ReturnType<typeof createApiApp>,
  route: Route,
  cookie: string | null,
  origin: string,
): Promise<number> {
  const hasBody = !["GET", "HEAD", "DELETE"].includes(route.method);
  const response = await asApplicationRole(() =>
    app.request(
      concretePath(route.path),
      {
        method: route.method,
        headers: {
          origin,
          ...(cookie ? { cookie } : {}),
          ...(hasBody ? { "content-type": "application/json" } : {}),
        },
        ...(hasBody ? { body: "{}" } : {}),
      },
      ENV,
    ),
  );
  return response.status;
}

async function collectStatuses(
  app: ReturnType<typeof createApiApp>,
  routes: readonly Route[],
  cookie: string | null,
  origin: (route: Route) => string,
) {
  const statuses: Record<string, number> = {};
  for (const route of routes) {
    statuses[route.key] = await statusOf(app, route, cookie, origin(route));
  }
  return statuses;
}

function notUnauthorized(statuses: Record<string, number>) {
  return Object.entries(statuses)
    .filter(([, status]) => status !== 401)
    .map(([key, status]) => `${key} -> ${status}`);
}

describe("session surfaces: a session works only on the surface that created it", () => {
  let labCookie: string;
  let portalCookie: string;
  let routes: Route[];

  beforeAll(async () => {
    await truncateAll();
    const staff = await seedUser("surface-staff");
    await seedLab("surface-lab");
    await seedMember("surface-lab", staff.id, new Date("2021-01-01"), "owner");
    const customer = await seedPortalUser(
      "surface-customer",
      "customer@client.test",
    );
    const [customerRow] = await db
      .insert(customerTable)
      .values({
        name: "Cliente",
        labOrganizationId: "surface-lab",
      })
      .returning({ id: customerTable.id });
    await seedPortalAccess({
      labOrganizationId: "surface-lab",
      portalUserId: customer.id,
      customerId: customerRow?.id ?? -1,
    });
    labCookie = (await signInWithMagicLink(staff.email)).cookie;
    portalCookie = (await signInWithPortalMagicLink(customer.email)).cookie;
    expect(labCookie).toContain("lab.session_token=");
    expect(portalCookie).toContain("portal.session_token=");
    routes = mountedRoutes();
  });

  it("classifies every mounted route, and the public list names only mounted routes", () => {
    const keys = new Set(routes.map((route) => route.key));
    expect(routes.length).toBeGreaterThan(400);
    expect([...PUBLIC_ROUTES].filter((key) => !keys.has(key))).toEqual([]);
    expect([...EITHER_SURFACE_ROUTES].filter((key) => !keys.has(key))).toEqual(
      [],
    );
    expect([...AUTH_HANDLER_ROUTES].filter((key) => !keys.has(key))).toEqual(
      [],
    );
  });

  it("every non-public route answers 401 without a session", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const guarded = routes.filter(
      (route) =>
        !PUBLIC_ROUTES.has(route.key) && !AUTH_HANDLER_ROUTES.has(route.key),
    );
    const statuses = await collectStatuses(app, guarded, null, (route) =>
      route.surface === "portal" ? PORTAL : WEB,
    );
    expect(notUnauthorized(statuses)).toEqual([]);
  }, 600_000);

  it("every lab route refuses a portal session presented under the lab cookie name", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const forged = renameCookies(portalCookie, "portal", "lab");
    const labRoutes = routes.filter(
      (route) =>
        (route.surface === "lab" || route.surface === "either") &&
        !PUBLIC_ROUTES.has(route.key) &&
        !AUTH_HANDLER_ROUTES.has(route.key),
    );
    expect(labRoutes.length).toBeGreaterThan(300);
    const statuses = await collectStatuses(app, labRoutes, forged, () => WEB);
    expect(notUnauthorized(statuses)).toEqual([]);
  }, 600_000);

  it("every portal route refuses a lab session presented under the portal cookie name", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const forged = renameCookies(labCookie, "lab", "portal");
    const portalRoutes = routes.filter(
      (route) => route.surface === "portal" && !PUBLIC_ROUTES.has(route.key),
    );
    expect(portalRoutes.length).toBeGreaterThan(30);
    const statuses = await collectStatuses(
      app,
      portalRoutes,
      forged,
      () => PORTAL,
    );
    expect(notUnauthorized(statuses)).toEqual([]);
  }, 600_000);

  it("every API-key route ignores a staff session cookie", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const keyRoutes = routes.filter(
      (route) => route.surface === "api-key" && !PUBLIC_ROUTES.has(route.key),
    );
    expect(keyRoutes.length).toBeGreaterThan(20);
    const statuses = await collectStatuses(
      app,
      keyRoutes,
      labCookie,
      () => WEB,
    );
    expect(notUnauthorized(statuses)).toEqual([]);
  }, 600_000);

  it("the genuine cookies still open their own surface (controls)", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const lab = await asApplicationRole(() =>
      app.request(
        "/api/auth/lab/get-session",
        {
          headers: { cookie: labCookie, origin: WEB },
        },
        ENV,
      ),
    );
    const portal = await asApplicationRole(() =>
      app.request(
        "/api/auth/portal/get-session",
        {
          headers: { cookie: portalCookie, origin: PORTAL },
        },
        ENV,
      ),
    );
    expect((await lab.json()).user.id).toBe("surface-staff");
    expect((await portal.json()).user.id).toBe("surface-customer");

    const labRoute = routes.find((route) => route.key === "GET /api/units");
    const portalRoute = routes.find(
      (route) => route.key === "GET /api/portal/branding",
    );
    expect(labRoute && portalRoute).toBeTruthy();
    if (!labRoute || !portalRoute) return;
    expect(await statusOf(app, labRoute, labCookie, WEB)).not.toBe(401);
    expect(await statusOf(app, portalRoute, portalCookie, PORTAL)).not.toBe(
      401,
    );
  });

  it("Better Auth's own endpoints see no session for a cookie from the other surface", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const cases = [
      ["lab", renameCookies(portalCookie, "portal", "lab"), WEB],
      ["portal", renameCookies(labCookie, "lab", "portal"), PORTAL],
    ] as const;
    for (const [surface, cookie, origin] of cases) {
      const session = await asApplicationRole(() =>
        app.request(
          `/api/auth/${surface}/get-session`,
          {
            headers: { cookie, origin },
          },
          ENV,
        ),
      );
      expect(await session.json()).toBeNull();

      const setActive = await asApplicationRole(() =>
        app.request(
          surface === "lab"
            ? "/api/auth/lab/organization/set-active"
            : "/api/portal/accesses/active",
          {
            method: "POST",
            headers: { cookie, origin, "content-type": "application/json" },
            body: JSON.stringify(
              surface === "lab"
                ? { organizationId: "surface-lab" }
                : { accessId: 1 },
            ),
          },
          ENV,
        ),
      );
      expect(setActive.status).toBe(401);
    }
  });

  it("a portal sign-in link cannot be redeemed on the lab surface, nor a lab link on the portal", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const portalToken = await seedMagicLinkToken(
      "customer@client.test",
      "portal",
    );
    const labToken = await seedMagicLinkToken("surface-staff@lab.test", "lab");

    const atLab = await asApplicationRole(() =>
      app.request(
        `/api/auth/lab/magic-link/verify?token=${portalToken}&callbackURL=${encodeURIComponent(`${WEB}/dashboard`)}`,
        {},
        ENV,
      ),
    );
    const atPortal = await asApplicationRole(() =>
      app.request(
        `/api/auth/portal/magic-link/verify?token=${labToken}&callbackURL=${encodeURIComponent(`${PORTAL}/`)}`,
        {},
        ENV,
      ),
    );
    expect(atLab.headers.getSetCookie().join(";")).not.toContain(
      "session_token=",
    );
    expect(atPortal.headers.getSetCookie().join(";")).not.toContain(
      "session_token=",
    );
  });
});

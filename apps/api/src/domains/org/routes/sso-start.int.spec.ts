/**
 * sso-start.int.spec.ts [HIGH RISK]: the SSO sign-in handshake, past `signInSSO`.
 *
 * `sso.int.spec.ts` runs with the harness's fake lab auth (only `getSession`), so
 * it stops before `POST /api/sso/start` reaches Better Auth. This spec runs the
 * REAL Better Auth instance (its SSO plugin, its state storage, its signed
 * cookies) against the worker database, as `calibra_app`, with no IdP: the
 * provider row names the IdP's endpoints, so `signInSSO` needs no discovery, and
 * the callback is answered with the IdP's own refusal (`error=access_denied`), so
 * no token exchange runs.
 *
 *   REQ-SSO-START-1  `POST /api/sso/start` answers the IdP URL AND forwards the
 *                    signed state cookie Better Auth sets (`lab.state`).
 *   REQ-SSO-START-2  start → callback: the callback, called as the browser calls
 *                    it (the IdP's `state`, the cookie start set), passes Better
 *                    Auth's state check and reaches the IdP's answer; without
 *                    the cookie it fails with `state_mismatch` (what every SSO
 *                    sign-in hit before the fix).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { db } from "@calibra-facil/db";
import { ssoProvider } from "@calibra-facil/db/schema";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedLab,
  seedUser,
} from "../../../../test/integration/identity-fixtures";
import { mountAuthRoutes } from "../../../server/auth-routes";
import type { Env } from "../../../server/env";
import { ssoRouter } from "./sso";

// The REAL Better Auth instances (the harness's fakes only have `getSession`).
vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

const WEB = "http://localhost:5173";
const LAB = "lab-sso";
const PROVIDER_ID = "lab-sso-oidc";
const IDP = "https://idp.example.com";

async function seedVerifiedProvider() {
  const owner = await seedUser("sso-owner");
  await seedLab(LAB);
  await db.insert(ssoProvider).values({
    id: `ssop-${PROVIDER_ID}`,
    providerId: PROVIDER_ID,
    issuer: IDP,
    domain: "https://lab-sso.example.com",
    domainVerified: true,
    organizationId: LAB,
    userId: owner.id,
    // Every endpoint named: `signInSSO` runs no discovery (no network).
    oidcConfig: JSON.stringify({
      issuer: IDP,
      clientId: "lab-sso-client",
      clientSecret: "lab-sso-secret",
      pkce: true,
      scopes: ["openid", "email", "profile"],
      discoveryEndpoint: `${IDP}/.well-known/openid-configuration`,
      authorizationEndpoint: `${IDP}/authorize`,
      tokenEndpoint: `${IDP}/token`,
      userInfoEndpoint: `${IDP}/userinfo`,
      jwksEndpoint: `${IDP}/jwks`,
    }),
  });
}

function startSso(body: Record<string, unknown>) {
  return ssoRouter.request("/start", {
    method: "POST",
    headers: { "content-type": "application/json", origin: WEB },
    body: JSON.stringify(body),
  });
}

/** `name=value` pairs of a response's `Set-Cookie` headers, as a browser sends them back. */
function cookieHeaderOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/** The IdP, refusing the sign-in: it redirects to the callback with the state it received. */
function idpRefusal(authorizationUrl: string, cookie: string | null) {
  const url = new URL(authorizationUrl);
  const state = url.searchParams.get("state");
  const redirectUri = url.searchParams.get("redirect_uri");
  expect(state).toBeTruthy();
  expect(redirectUri).toBeTruthy();
  const callback = new URL(redirectUri ?? "");
  callback.searchParams.set("state", state ?? "");
  callback.searchParams.set("error", "access_denied");

  const app = new Hono<{ Bindings: Env }>();
  mountAuthRoutes(app);
  return app.request(`${callback.pathname}${callback.search}`, {
    headers: { origin: WEB, ...(cookie ? { cookie } : {}) },
  });
}

describe("POST /api/sso/start with the real Better Auth", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedVerifiedProvider();
  });

  it("REQ-SSO-START-1: answers the IdP URL and forwards Better Auth's signed state cookie", async () => {
    const res = await startSso({
      organizationSlug: LAB,
      email: "tecnico@lab-sso.example.com",
      redirectPath: "/dashboard/jobs",
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.redirect).toBe(true);
    const authorizationUrl = new URL(body.url);
    expect(authorizationUrl.origin + authorizationUrl.pathname).toBe(
      `${IDP}/authorize`,
    );
    expect(authorizationUrl.searchParams.get("client_id")).toBe(
      "lab-sso-client",
    );
    expect(authorizationUrl.searchParams.get("login_hint")).toBe(
      "tecnico@lab-sso.example.com",
    );

    const cookies = res.headers.getSetCookie();
    const stateCookie = cookies.find((cookie) =>
      cookie.startsWith("lab.state="),
    );
    expect(stateCookie, `Set-Cookie: ${JSON.stringify(cookies)}`).toBeDefined();
    // Signed (`value.signature`), scoped to the whole API so the callback gets it.
    expect(stateCookie).toMatch(/^lab\.state=[^;]+\.[^;]+;/);
    expect(stateCookie).toMatch(/Path=\//i);
    expect(stateCookie).toMatch(/HttpOnly/i);
  });

  it("REQ-SSO-START-2: the callback accepts the state with the cookie start set, and refuses it without (state_mismatch)", async () => {
    const res = await startSso({
      organizationSlug: LAB,
      redirectPath: "/dashboard/jobs",
    });
    expect(res.status).toBe(200);
    const { url } = await res.json();

    // Without the cookie (what the browser held before the fix): Better Auth
    // refuses the state before it looks at anything the IdP said.
    const withoutCookie = await idpRefusal(url, null);
    expect(withoutCookie.status).toBe(302);
    const refused = new URL(withoutCookie.headers.get("location") ?? "");
    expect(refused.searchParams.get("error")).toBe("state_mismatch");

    // With the cookie: the state passes and the callback goes on to the IdP's
    // own answer. (The route sets no errorCallbackURL, so Better Auth reports it
    // on its default error page; the error code is what tells the two apart.)
    const withCookie = await idpRefusal(url, cookieHeaderOf(res));
    expect(withCookie.status).toBe(302);
    const accepted = new URL(withCookie.headers.get("location") ?? "");
    expect(accepted.searchParams.get("error")).toBe("access_denied");
  });
});

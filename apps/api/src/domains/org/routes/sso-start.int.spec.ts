import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { db } from "@calibra-facil/db";
import { ssoProvider } from "@calibra-facil/db/schema";
import { truncateAll } from "../../../../test/integration/db";
import { inSequence } from "../../../../test/integration/in-sequence";
import {
  seedLab,
  seedUser,
} from "../../../../test/integration/identity-fixtures";
import { mountAuthRoutes } from "../../../server/auth-routes";
import type { Env } from "../../../server/env";
import { ssoRouter } from "./sso";

vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

const work = vi.hoisted(() => ({ slugLookups: 0, orgScopes: 0 }));

vi.mock("../identity", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../identity")>();
  return {
    ...actual,
    findLabSsoProviderBySlug: (slug: string) => {
      work.slugLookups += 1;
      return actual.findLabSsoProviderBySlug(slug);
    },
  };
});

vi.mock("../../../lib/org-db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/org-db")>();
  return {
    ...actual,
    orgDb: (organizationId: string) => {
      work.orgScopes += 1;
      return actual.orgDb(organizationId);
    },
  };
});

const WEB = "http://localhost:5173";
const LAB = "lab-sso";
const PROVIDER_ID = "lab-sso-oidc";
const IDP = "https://idp.example.com";

async function seedProvider(
  params: {
    lab?: string;
    providerId?: string;
    issuer?: string;
    domainVerified?: boolean;
  } = {},
) {
  const lab = params.lab ?? LAB;
  const providerId = params.providerId ?? PROVIDER_ID;
  const issuer = params.issuer ?? IDP;
  const owner = await seedUser(`${lab}-owner`);
  await seedLab(lab);
  await db.insert(ssoProvider).values({
    id: `ssop-${providerId}`,
    providerId,
    issuer,
    domain: `https://${lab}.example.com`,
    domainVerified: params.domainVerified ?? true,
    organizationId: lab,
    userId: owner.id,
    oidcConfig: JSON.stringify({
      issuer,
      clientId: `${lab}-client`,
      clientSecret: `${lab}-secret`,
      pkce: true,
      scopes: ["openid", "email", "profile"],
      discoveryEndpoint: `${issuer}/.well-known/openid-configuration`,
      authorizationEndpoint: `${issuer}/authorize`,
      tokenEndpoint: `${issuer}/token`,
      userInfoEndpoint: `${issuer}/userinfo`,
      jwksEndpoint: `${issuer}/jwks`,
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

function cookieHeaderOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

function callbackRequest(callback: URL, cookie: string | null) {
  const app = new Hono<{ Bindings: Env }>();
  mountAuthRoutes(app);
  return app.request(`${callback.pathname}${callback.search}`, {
    headers: { origin: WEB, ...(cookie ? { cookie } : {}) },
  });
}

function idpRefusal(authorizationUrl: string, cookie: string | null) {
  const url = new URL(authorizationUrl);
  const state = url.searchParams.get("state");
  const redirectUri = url.searchParams.get("redirect_uri");
  expect(state).toBeTruthy();
  expect(redirectUri).toBeTruthy();
  const callback = new URL(redirectUri ?? "");
  callback.searchParams.set("state", state ?? "");
  callback.searchParams.set("error", "access_denied");
  return callbackRequest(callback, cookie);
}

function redirectTarget(response: Response) {
  expect(response.status).toBe(302);
  const location = new URL(response.headers.get("location") ?? "");
  return {
    page: `${location.origin}${location.pathname}`,
    error: location.searchParams.get("error"),
    source: location.searchParams.get("source"),
    redirect: location.searchParams.get("redirect"),
  };
}

describe("POST /api/sso/start with the real Better Auth", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedProvider();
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
      `${LAB}-client`,
    );
    expect(authorizationUrl.searchParams.get("login_hint")).toBe(
      "tecnico@lab-sso.example.com",
    );

    const cookies = res.headers.getSetCookie();
    const stateCookie = cookies.find((cookie) =>
      cookie.startsWith("lab.state="),
    );
    expect(stateCookie, `Set-Cookie: ${JSON.stringify(cookies)}`).toBeDefined();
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

    const withoutCookie = await idpRefusal(url, null);
    expect(redirectTarget(withoutCookie).error).toBe("state_mismatch");

    const withCookie = await idpRefusal(url, cookieHeaderOf(res));
    expect(redirectTarget(withCookie).error).toBe("access_denied");
  });

  it("REQ-SSO-START-3: an IdP refusal ends on the sign-in page with the reason and the redirect path", async () => {
    const res = await startSso({
      organizationSlug: LAB,
      redirectPath: "/dashboard/jobs",
    });
    const { url } = await res.json();

    const refused = await idpRefusal(url, cookieHeaderOf(res));
    expect(redirectTarget(refused)).toEqual({
      page: `${WEB}/sign-in`,
      error: "access_denied",
      source: "sso",
      redirect: "/dashboard/jobs",
    });
  });

  it("REQ-SSO-START-3: a missing state cookie, and a state Better Auth no longer holds, end on the sign-in page too", async () => {
    const res = await startSso({
      organizationSlug: LAB,
      redirectPath: "/dashboard/jobs",
    });
    const { url } = await res.json();

    expect(redirectTarget(await idpRefusal(url, null))).toEqual({
      page: `${WEB}/sign-in`,
      error: "state_mismatch",
      source: "sso",
      redirect: "/dashboard/jobs",
    });

    const callback = new URL(
      new URL(url).searchParams.get("redirect_uri") ?? "",
    );
    callback.searchParams.set("state", "not-a-state-better-auth-issued");
    callback.searchParams.set("code", "any-code");
    expect(
      redirectTarget(await callbackRequest(callback, cookieHeaderOf(res))),
    ).toEqual({
      page: `${WEB}/sign-in`,
      error: "state_mismatch",
      source: "sso",
      redirect: null,
    });
  });

  it("REQ-SSO-START-4: an unknown slug, a laboratory without SSO and an unverified provider are indistinguishable", async () => {
    await seedLab("lab-without-sso");
    await seedProvider({
      lab: "lab-unverified",
      providerId: "lab-unverified-oidc",
      issuer: "https://idp-unverified.example.com",
      domainVerified: false,
    });

    const answers = await inSequence(
      ["no-such-lab", "lab-without-sso", "lab-unverified"],
      async (organizationSlug) => {
        work.slugLookups = 0;
        work.orgScopes = 0;
        const res = await startSso({
          organizationSlug,
          email: "someone@example.com",
          redirectPath: "/dashboard",
        });
        return {
          status: res.status,
          body: await res.json(),
          cookies: res.headers.getSetCookie(),
          slugLookups: work.slugLookups,
          orgScopes: work.orgScopes,
        };
      },
    );

    expect(answers[0]).toEqual({
      status: 404,
      body: {
        error: "O SSO não está disponível para esta organização.",
        code: "sso_unavailable",
      },
      cookies: [],
      slugLookups: 1,
      orgScopes: 0,
    });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  it("REQ-SSO-START-4: the callback answers a known and an unknown provider id alike", async () => {
    const outcomes = await inSequence(
      [PROVIDER_ID, "no-such-provider"],
      async (providerId) => {
        const forged = new URL(
          `http://localhost:3000/api/auth/lab/sso/callback/${providerId}`,
        );
        forged.searchParams.set("state", "forged-state");
        forged.searchParams.set("code", "any-code");
        const stateless = new URL(forged);
        stateless.searchParams.delete("state");
        return [
          redirectTarget(await callbackRequest(forged, null)),
          redirectTarget(await callbackRequest(stateless, null)),
        ];
      },
    );

    expect(outcomes[1]).toEqual(outcomes[0]);
    expect(outcomes[0]?.[0]).toMatchObject({
      page: `${WEB}/sign-in`,
      source: "sso",
    });
  });
});

function instanceProvider() {
  return ssoRouter.request("/instance-provider", {
    headers: { origin: WEB },
  });
}

describe("one-button sign-in (SSO_DEFAULT_ORGANIZATION)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("REQ-SSO-ONE-1: unset, no provider is offered even when the instance has exactly one, and a start needs a slug", async () => {
    vi.stubEnv("SSO_DEFAULT_ORGANIZATION", "");
    await seedProvider();

    const offered = await instanceProvider();
    expect(offered.status).toBe(200);
    expect(await offered.json()).toEqual({ provider: null });

    const res = await startSso({ redirectPath: "/dashboard" });
    expect(res.status).toBe(400);
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("REQ-SSO-ONE-2: set, it offers the provider's name only, and a start without a slug goes to that laboratory's IdP with the state cookie", async () => {
    vi.stubEnv("SSO_DEFAULT_ORGANIZATION", LAB);
    await seedProvider({
      issuer: "https://login.microsoftonline.com/atek-tenant/v2.0",
    });

    const offered = await instanceProvider();
    expect(offered.status).toBe(200);
    const body = await offered.json();
    expect(body).toEqual({ provider: { name: "Microsoft" } });
    expect(JSON.stringify(body)).not.toContain(LAB);
    expect(JSON.stringify(body)).not.toContain("atek-tenant");

    const res = await startSso({ redirectPath: "/dashboard/jobs" });
    expect(res.status).toBe(200);
    const { url } = await res.json();
    const authorizationUrl = new URL(url);
    expect(authorizationUrl.origin + authorizationUrl.pathname).toBe(
      "https://login.microsoftonline.com/atek-tenant/v2.0/authorize",
    );
    expect(authorizationUrl.searchParams.get("client_id")).toBe(
      `${LAB}-client`,
    );
    expect(authorizationUrl.searchParams.has("login_hint")).toBe(false);
    expect(
      res.headers.getSetCookie().some((c) => c.startsWith("lab.state=")),
    ).toBe(true);
  });

  it("REQ-SSO-ONE-2: any other issuer is offered by its host name", async () => {
    vi.stubEnv("SSO_DEFAULT_ORGANIZATION", LAB);
    await seedProvider({
      issuer: "https://sso.lab-sso.example.com/realms/lab",
    });

    const body = await (await instanceProvider()).json();
    expect(body).toEqual({ provider: { name: "sso.lab-sso.example.com" } });
  });

  it("REQ-SSO-ONE-3: with several laboratories, the slug-less start reaches only the named laboratory's IdP; the others keep their own", async () => {
    vi.stubEnv("SSO_DEFAULT_ORGANIZATION", "lab-a");
    await seedProvider({
      lab: "lab-a",
      providerId: "lab-a-oidc",
      issuer: "https://idp-a.example.com",
    });
    await seedProvider({
      lab: "lab-b",
      providerId: "lab-b-oidc",
      issuer: "https://idp-b.example.com",
    });

    const slugless = await startSso({});
    expect(slugless.status).toBe(200);
    const sluglessUrl = new URL((await slugless.json()).url);
    expect(sluglessUrl.origin).toBe("https://idp-a.example.com");
    expect(sluglessUrl.searchParams.get("client_id")).toBe("lab-a-client");

    const empty = await startSso({ organizationSlug: "" });
    expect(empty.status).toBe(400);

    const labB = await startSso({ organizationSlug: "lab-b" });
    expect(labB.status).toBe(200);
    const labBUrl = new URL((await labB.json()).url);
    expect(labBUrl.origin).toBe("https://idp-b.example.com");
    expect(labBUrl.searchParams.get("client_id")).toBe("lab-b-client");

    const offered = await (await instanceProvider()).json();
    expect(offered).toEqual({ provider: { name: "idp-a.example.com" } });
  });

  it("REQ-SSO-ONE-4: a named laboratory that cannot sign in offers no provider", async () => {
    await seedProvider({ domainVerified: false });
    await seedLab("lab-without-sso");

    const answers = await inSequence(
      ["no-such-lab", "lab-without-sso", LAB],
      async (slug) => {
        vi.stubEnv("SSO_DEFAULT_ORGANIZATION", slug);
        return [slug, await (await instanceProvider()).json()];
      },
    );
    expect(Object.fromEntries(answers)).toEqual({
      "no-such-lab": { provider: null },
      "lab-without-sso": { provider: null },
      [LAB]: { provider: null },
    });
  });
});

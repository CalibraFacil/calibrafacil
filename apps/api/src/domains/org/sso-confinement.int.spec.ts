import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  account,
  session as sessionTable,
  ssoProvider,
  user,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { truncateAll } from "../../../test/integration/db";
import { asApplicationRole } from "../../../test/integration/application-role";
import {
  seedLab,
  seedMember,
  seedUser,
  signInWithMagicLink,
} from "../../../test/integration/identity-fixtures";
import { createApiApp } from "../../app";
import { testMethodEngine } from "../../../test/method-engine";

vi.mock("@calibra-facil/auth", async (importOriginal) => importOriginal());

const WEB = "http://localhost:5173";
const IDP = "https://idp.lab-a.example";
const PERSON = "person@lab-a.example";
const ENV = {
  NODE_ENV: "test",
  APP_URL: WEB,
  PORTAL_APP_URL: "http://localhost:5174",
  API_URL: "http://localhost:3000",
};
const NOW = new Date("2021-01-01T00:00:00.000Z");
const realFetch = globalThis.fetch;

function urlOf(input: string | URL | Request): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function stubIdentityProvider() {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = urlOf(input);
    if (url === `${IDP}/token`) {
      return Response.json({
        access_token: "idp-access-token",
        token_type: "Bearer",
        expires_in: 3600,
      });
    }
    if (url === `${IDP}/userinfo`) {
      return Response.json({
        sub: "idp-subject-1",
        email: PERSON,
        email_verified: true,
        name: "Person",
      });
    }
    return realFetch(input, init);
  });
}

async function seedTwoLabs() {
  await seedLab("lab-a");
  await seedLab("lab-b");
  await seedUser("owner-a", "owner@lab-a.example");
  await seedUser("person", PERSON);
  await db
    .update(user)
    .set({ emailVerified: true })
    .where(eq(user.id, "person"));
  await seedMember("lab-a", "owner-a", NOW, "owner");
  await seedMember("lab-a", "person", NOW, "technician");
  await seedMember("lab-b", "person", NOW, "admin");
  await db.insert(ssoProvider).values({
    id: "ssop-lab-a",
    providerId: "lab-a-oidc",
    issuer: IDP,
    domain: "https://lab-a.example",
    domainVerified: true,
    organizationId: "lab-a",
    userId: "owner-a",
    oidcConfig: JSON.stringify({
      issuer: IDP,
      clientId: "lab-a-client",
      clientSecret: "lab-a-secret",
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

function request(
  path: string,
  init: { method?: string; cookie?: string; body?: unknown } = {},
) {
  const app = createApiApp({ methodEngine: testMethodEngine });
  return asApplicationRole(() =>
    app.request(
      path,
      {
        method: init.method ?? "GET",
        headers: {
          origin: WEB,
          ...(init.cookie ? { cookie: init.cookie } : {}),
          ...(init.body === undefined
            ? {}
            : { "content-type": "application/json" }),
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      },
      ENV,
    ),
  );
}

function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter((cookie) => !cookie?.endsWith("="))
    .join("; ");
}

function sessionTokenOnly(cookie: string): string {
  return cookie
    .split("; ")
    .filter((part) => part.startsWith("lab.session_token="))
    .join("; ");
}

async function signInThroughLabA(): Promise<string> {
  const start = await request("/api/sso/start", {
    method: "POST",
    body: { organizationSlug: "lab-a", redirectPath: "/dashboard" },
  });
  expect(start.status).toBe(200);
  const { url } = await start.json();
  const authorize = new URL(url);
  const callback = new URL(authorize.searchParams.get("redirect_uri") ?? "");
  callback.searchParams.set("state", authorize.searchParams.get("state") ?? "");
  callback.searchParams.set("code", "idp-code");

  const done = await request(`${callback.pathname}${callback.search}`, {
    cookie: cookiesOf(start),
  });
  expect(done.status).toBe(302);
  const cookie = cookiesOf(done);
  expect(cookie).toContain("lab.session_token=");
  return cookie;
}

async function sessionOf(cookie: string) {
  const response = await request("/api/auth/lab/get-session", { cookie });
  return (await response.json()).session;
}

describe("a session started through a laboratory's identity provider stays in that laboratory", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedTwoLabs();
    stubIdentityProvider();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("records the provider's laboratory on the session and lands there", async () => {
    const cookie = await signInThroughLabA();
    expect(await sessionOf(cookie)).toMatchObject({
      ssoOrganizationId: "lab-a",
      activeOrganizationId: "lab-a",
    });
    expect((await request("/api/units", { cookie })).status).toBe(200);
  });

  it("refuses switching to another laboratory the person belongs to", async () => {
    const cookie = await signInThroughLabA();

    const toB = await request("/api/auth/lab/organization/set-active", {
      method: "POST",
      cookie,
      body: { organizationId: "lab-b" },
    });
    expect(toB.status).toBe(403);
    expect((await toB.json()).message).toBe("sso_session_confined");

    const bySlug = await request("/api/auth/lab/organization/set-active", {
      method: "POST",
      cookie,
      body: { organizationSlug: "lab-b" },
    });
    expect(bySlug.status).toBe(403);

    const toA = await request("/api/auth/lab/organization/set-active", {
      method: "POST",
      cookie,
      body: { organizationId: "lab-a" },
    });
    expect(toA.status).toBe(200);
  });

  it("refuses every laboratory route when the session points elsewhere by any other path", async () => {
    const cookie = sessionTokenOnly(await signInThroughLabA());
    await db
      .update(sessionTable)
      .set({ activeOrganizationId: "lab-b" })
      .where(eq(sessionTable.userId, "person"));

    const response = await request("/api/units", { cookie });
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("sso_session_confined");
  });

  it("a sign-in by the person's own method elsewhere is not confined (control)", async () => {
    const { cookie } = await signInWithMagicLink(PERSON);
    const toB = await request("/api/auth/lab/organization/set-active", {
      method: "POST",
      cookie,
      body: { organizationId: "lab-b" },
    });
    expect(toB.status).toBe(200);
    expect((await sessionOf(cookie)).ssoOrganizationId ?? null).toBeNull();
  });
});

describe("the slug of a laboratory that signs in through its own provider is fixed", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedTwoLabs();
    await seedUser("owner-b", "owner@lab-b.example");
    await seedMember("lab-b", "owner-b", NOW, "owner");
  });

  it("refuses a slug change for the laboratory with a provider and allows it for another", async () => {
    const ownerA = (await signInWithMagicLink("owner@lab-a.example")).cookie;
    const lockedChange = await request("/api/auth/lab/organization/update", {
      method: "POST",
      cookie: ownerA,
      body: { data: { slug: "taken-over" }, organizationId: "lab-a" },
    });
    expect(lockedChange.status).toBe(403);
    expect((await lockedChange.json()).message).toBe(
      "organization_slug_locked",
    );

    const ownerB = (await signInWithMagicLink("owner@lab-b.example")).cookie;
    const freeChange = await request("/api/auth/lab/organization/update", {
      method: "POST",
      cookie: ownerB,
      body: { data: { slug: "lab-b-renamed" }, organizationId: "lab-b" },
    });
    expect(freeChange.status).toBe(200);
  });
});

describe("migration 0166: open sessions that came through a provider are confined", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedTwoLabs();
  });

  it("confines a session on the provider's laboratory for a person linked to that provider, and nothing else", async () => {
    await db.insert(account).values({
      id: "acc-sso",
      accountId: "idp-subject-1",
      providerId: "lab-a-oidc",
      userId: "person",
      createdAt: NOW,
      updatedAt: NOW,
    });
    const row = (id: string, userId: string, active: string) => ({
      id,
      token: `token-${id}`,
      userId,
      activeOrganizationId: active,
      expiresAt: new Date("2099-01-01T00:00:00.000Z"),
      createdAt: NOW,
      updatedAt: NOW,
    });
    await db
      .insert(sessionTable)
      .values([
        row("person-on-a", "person", "lab-a"),
        row("person-on-b", "person", "lab-b"),
        row("owner-on-a", "owner-a", "lab-a"),
      ]);

    const statements = readFileSync(
      new URL(
        "../../../../../packages/db/drizzle/0166_sso_session_laboratory.sql",
        import.meta.url,
      ),
      "utf8",
    )
      .split("--> statement-breakpoint")
      .map((part) => part.trim())
      .filter(Boolean);
    await db.transaction(async (tx) => {
      for (const statement of statements) await tx.execute(sql.raw(statement));
    });

    const confined = Object.fromEntries(
      (
        await db
          .select({
            id: sessionTable.id,
            sso: sessionTable.ssoOrganizationId,
          })
          .from(sessionTable)
      ).map((entry) => [entry.id, entry.sso]),
    );
    expect(confined).toEqual({
      "person-on-a": "lab-a",
      "person-on-b": null,
      "owner-on-a": null,
    });
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { ssoRouter } from "./sso";
import { db } from "@calibra-facil/db";
import { ssoProvider } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedProvider(params: {
  organizationId: string;
  userId: string;
  providerId: string;
  issuer?: string;
  domainVerified?: boolean;
}): Promise<string> {
  await db.insert(ssoProvider).values({
    id: `ssop-${params.providerId}`,
    issuer: params.issuer ?? `https://idp.${params.providerId}.example.com`,
    oidcConfig: JSON.stringify({
      clientId: "client-1234567890",
      pkce: true,
      scopes: ["openid", "email", "profile"],
    }),
    userId: params.userId,
    providerId: params.providerId,
    organizationId: params.organizationId,
    domain: `https://${params.providerId}.example.com`,
    domainVerified: params.domainVerified ?? false,
  });
  return params.providerId;
}

const VALID_CREATE_BODY = {
  providerId: "acme-oidc",
  issuer: "https://login.acme.example.com",
  domain: "acme.example.com",
  clientId: "client-id-123",
  clientSecret: "client-secret-456",
};

describe("ssoRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SSO-001: GET /providers returns ONLY the authed org's provider (org B's config does not leak)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "owner" });
    const orgB = await seedOrg({ orgId: "org-b", role: "owner" });

    await seedProvider({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      providerId: "orgb-secret-idp",
      issuer: "https://idp.orgb-secret.example.com",
      domainVerified: true,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await ssoRouter.request("/providers", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.provider).toBeNull();
    expect(JSON.stringify(body)).not.toContain("orgb-secret");
  });

  it("REQ-SSO-001: GET /providers surfaces the authed org's OWN provider, org-scoped", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "owner" });
    const orgB = await seedOrg({ orgId: "org-b", role: "owner" });

    await seedProvider({
      organizationId: orgA.orgId,
      userId: orgA.userId,
      providerId: "orga-idp",
      issuer: "https://idp.orga.example.com",
      domainVerified: true,
    });
    await seedProvider({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      providerId: "orgb-idp",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await ssoRouter.request("/providers", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.provider).not.toBeNull();
    expect(body.provider.providerId).toBe("orga-idp");
    expect(body.provider.organizationId).toBe(orgA.orgId);
    expect(body.provider.providerId).not.toBe("orgb-idp");
  });

  it("REQ-SSO-002: GET /providers as role=member -> 403 (organization:update permission denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await ssoRouter.request("/providers", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);
  });

  it("REQ-SSO-002: GET /providers as role=admin -> 200 (admin has organization:update + is in requireRole list)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await ssoRouter.request("/providers", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.access.role).toBe("admin");
    expect(body.access.canManage).toBe(false);
  });

  it("REQ-SSO-002: POST /providers as role=member -> 403 (organization:update permission denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await ssoRouter.request("/providers", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_CREATE_BODY),
    });

    expect(res.status).toBe(403);
    const rows = await db
      .select({ id: ssoProvider.id })
      .from(ssoProvider)
      .where(eq(ssoProvider.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("REQ-SSO-002: POST /providers as role=admin -> 403 (requireRole(['owner']) is narrower than the read gate)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await ssoRouter.request("/providers", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_CREATE_BODY),
    });

    expect(res.status).toBe(403);
    const rows = await db
      .select({ id: ssoProvider.id })
      .from(ssoProvider)
      .where(eq(ssoProvider.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("REQ-SSO-002: DELETE /providers/:id as role=member -> 403 (organization:update permission denied)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const providerId = await seedProvider({
      organizationId: org.orgId,
      userId: org.userId,
      providerId: "deletable-idp",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await ssoRouter.request(`/providers/${providerId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);
    const rows = await db
      .select({ id: ssoProvider.id })
      .from(ssoProvider)
      .where(eq(ssoProvider.providerId, providerId));
    expect(rows).toHaveLength(1);
  });

  it("REQ-SSO-003: GET /providers unauthenticated -> 401", async () => {
    logout();
    const res = await ssoRouter.request("/providers", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-SSO-003: POST /providers unauthenticated -> 401", async () => {
    logout();
    const res = await ssoRouter.request("/providers", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_CREATE_BODY),
    });
    expect(res.status).toBe(401);
  });

  it("REQ-SSO-003: DELETE /providers/:id unauthenticated -> 401", async () => {
    logout();
    const res = await ssoRouter.request("/providers/some-idp", {
      method: "DELETE",
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-SSO-001: DELETE /providers/:id of another org's provider -> 404 (no cross-tenant delete)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "owner" });
    const orgB = await seedOrg({ orgId: "org-b", role: "owner" });

    const bProviderId = await seedProvider({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      providerId: "orgb-target-idp",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await ssoRouter.request(`/providers/${bProviderId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);
    const rows = await db
      .select({ id: ssoProvider.id })
      .from(ssoProvider)
      .where(eq(ssoProvider.providerId, bProviderId));
    expect(rows).toHaveLength(1);
  });

  it("REQ-SSO-001: POST /providers/:id/verify-domain of another org's provider -> 404 (no cross-tenant domain verify)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "owner" });
    const orgB = await seedOrg({ orgId: "org-b", role: "owner" });

    const bProviderId = await seedProvider({
      organizationId: orgB.orgId,
      userId: orgB.userId,
      providerId: "orgb-verify-idp",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await ssoRouter.request(
      `/providers/${bProviderId}/verify-domain`,
      { method: "POST", headers: JSON_HEADERS },
    );

    expect(res.status).toBe(404);
  });

  it("REQ-SSO-002: POST /providers as owner + existing provider -> 409 (one provider per org)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });
    await seedProvider({
      organizationId: org.orgId,
      userId: org.userId,
      providerId: "existing-idp",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await ssoRouter.request("/providers", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(VALID_CREATE_BODY),
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("provedor SSO");
  });

  it("REQ-SSO-004: POST /start for an unknown organizationSlug -> neutral 404 (no IdP call)", async () => {
    const res = await ssoRouter.request("/start", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ organizationSlug: "no-such-lab" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("sso_unavailable");
  });

  it("REQ-SSO-004: POST /start for a known org without an SSO provider -> the same neutral 404 (no IdP call)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });

    const res = await ssoRouter.request("/start", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ organizationSlug: org.orgId }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("sso_unavailable");
  });

  it("REQ-SSO-004: POST /start when the org's SSO domain is unverified -> the same neutral 404 (domain gate, no IdP call)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });
    await seedProvider({
      organizationId: org.orgId,
      userId: org.userId,
      providerId: "unverified-idp",
      domainVerified: false,
    });

    const res = await ssoRouter.request("/start", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ organizationSlug: org.orgId }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("sso_unavailable");
  });

  it("happy-path: a seeded verified provider round-trips through GET /providers, org-scoped + secret-masked", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });
    await seedProvider({
      organizationId: org.orgId,
      userId: org.userId,
      providerId: "round-trip-idp",
      issuer: "https://login.round-trip.example.com",
      domainVerified: true,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await ssoRouter.request("/providers", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.provider).not.toBeNull();
    expect(body.provider.providerId).toBe("round-trip-idp");
    expect(body.provider.organizationId).toBe(org.orgId);
    expect(body.provider.issuer).toBe("https://login.round-trip.example.com");
    expect(body.provider.domainVerified).toBe(true);
    expect(body.access.canManage).toBe(true);
    expect(body.access.canDelete).toBe(true);
    expect(body.provider.oidcConfig.clientIdLastFour).toBe("7890");
  });
});

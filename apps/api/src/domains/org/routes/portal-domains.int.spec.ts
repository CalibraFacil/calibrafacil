import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { portalDomainsRouter } from "./portal-domains";
import { db } from "@calibra-facil/db";
import { organizationCustomDomain } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedDomain(params: {
  organizationId: string;
  createdBy: string;
  hostname: string;
}): Promise<string> {
  const id = `dom-${params.organizationId}`;
  await db.insert(organizationCustomDomain).values({
    id,
    organizationId: params.organizationId,
    hostname: params.hostname,
    verificationToken: `tok-${params.organizationId}`,
    createdBy: params.createdBy,
  });
  return id;
}

describe("portalDomainsRouter — real DB + real middleware (LAB router)", () => {
  beforeEach(async () => {
    await truncateAll();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ Answer: [] }))),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("REQ-PD-001: GET / returns only the authenticated org's domain (tenant read isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedDomain({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      hostname: "portal.lab-a.example.com",
    });
    await seedDomain({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      hostname: "portal.lab-b.example.com",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await portalDomainsRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.domain).not.toBeNull();
    expect(body.domain.hostname).toBe("portal.lab-a.example.com");
    expect(JSON.stringify(body)).not.toContain("portal.lab-b.example.com");
  });

  it("REQ-PD-002: member is denied add/verify/delete (403); admin succeeds + persists", async () => {
    const memberOrg = await seedOrg({ orgId: "org-m", role: "member" });
    loginAs({ userId: memberOrg.userId, organizationId: memberOrg.orgId });

    const addAsMember = await portalDomainsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ hostname: "blocked.example.com" }),
    });
    expect(addAsMember.status).toBe(403);

    const verifyAsMember = await portalDomainsRouter.request("/verify", {
      method: "POST",
      headers: JSON_HEADERS,
    });
    expect(verifyAsMember.status).toBe(403);

    const deleteAsMember = await portalDomainsRouter.request("/", {
      method: "DELETE",
      headers: JSON_HEADERS,
    });
    expect(deleteAsMember.status).toBe(403);

    const afterMember = await db
      .select()
      .from(organizationCustomDomain)
      .where(eq(organizationCustomDomain.organizationId, memberOrg.orgId));
    expect(afterMember).toHaveLength(0);

    const adminOrg = await seedOrg({ orgId: "org-admin", role: "admin" });
    loginAs({ userId: adminOrg.userId, organizationId: adminOrg.orgId });

    const addAsAdmin = await portalDomainsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ hostname: "portal.lab-admin.example.com" }),
    });
    expect(addAsAdmin.status).toBe(201);
    const created = await addAsAdmin.json();
    expect(created.domain.hostname).toBe("portal.lab-admin.example.com");

    const rows = await db
      .select()
      .from(organizationCustomDomain)
      .where(eq(organizationCustomDomain.organizationId, adminOrg.orgId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.hostname).toBe("portal.lab-admin.example.com");
    expect(rows[0]?.organizationId).toBe(adminOrg.orgId);
  });

  it("REQ-PD-003: org A's DELETE never reaches another org's domain (no cross-tenant write)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const bDomainId = await seedDomain({
      organizationId: orgB.orgId,
      createdBy: orgB.userId,
      hostname: "portal.lab-b.example.com",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await portalDomainsRouter.request("/", {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const bRows = await db
      .select()
      .from(organizationCustomDomain)
      .where(eq(organizationCustomDomain.id, bDomainId));
    expect(bRows).toHaveLength(1);
    expect(bRows[0]?.hostname).toBe("portal.lab-b.example.com");
  });

  it("REQ-PD-004: GET / unauthenticated -> 401", async () => {
    logout();
    const res = await portalDomainsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("PD happy-path: admin POST then GET returns the persisted domain (round-trip)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const add = await portalDomainsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ hostname: "portal.roundtrip.example.com" }),
    });
    expect(add.status).toBe(201);

    const list = await portalDomainsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(list.status).toBe(200);
    const body = await list.json();
    expect(body.domain).not.toBeNull();
    expect(body.domain.hostname).toBe("portal.roundtrip.example.com");
  });
});

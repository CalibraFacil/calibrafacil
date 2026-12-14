import { beforeEach, describe, expect, it } from "vitest";
import { apiKeysRouter } from "./api-keys";
import { db } from "@calibra-facil/db";
import { organizationApiKey } from "@calibra-facil/db/schema";
import { createApiKeySecret } from "../../../lib/api-keys";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

type SeededKey = { id: string };

async function seedApiKey(params: {
  orgId: string;
  userId: string;
  id: string;
  name: string;
  revokedAt?: Date | null;
}): Promise<SeededKey> {
  const { keyPrefix, keyHash } = createApiKeySecret();
  await db.insert(organizationApiKey).values({
    id: params.id,
    organizationId: params.orgId,
    name: params.name,
    keyPrefix,
    keyHash,
    scopes: ["customers:read"],
    createdBy: params.userId,
    revokedAt: params.revokedAt ?? null,
  });
  return { id: params.id };
}

describe("apiKeysRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-AK-001: GET / returns only the caller org's keys; org-B key is absent", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      id: "key-a",
      name: "Key A",
    });
    await seedApiKey({
      orgId: orgB.orgId,
      userId: orgB.userId,
      id: "key-b",
      name: "Key B (leak row)",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await apiKeysRouter.request("/", { headers: JSON_HEADERS });

    expect(res.status).toBe(200);
    const body = await res.json();
    const ids: string[] = body.data.map((k: { id: string }) => k.id);
    expect(ids).toContain("key-a");
    expect(ids).not.toContain("key-b");
    expect(body.data).toHaveLength(1);
  });

  it("REQ-AK-002: revoke as role=member -> 403; as admin -> success + DB-persisted", async () => {
    const memberOrg = await seedOrg({ orgId: "org-m", role: "member" });
    const memberKey = await seedApiKey({
      orgId: memberOrg.orgId,
      userId: memberOrg.userId,
      id: "key-m",
      name: "Key M",
    });
    loginAs({ userId: memberOrg.userId, organizationId: memberOrg.orgId });

    const deniedRes = await apiKeysRouter.request(`/${memberKey.id}/revoke`, {
      method: "POST",
      headers: JSON_HEADERS,
    });
    expect(deniedRes.status).toBe(403);

    const stillActive = await db.query.organizationApiKey.findFirst({
      where: eq(organizationApiKey.id, memberKey.id),
    });
    expect(stillActive?.revokedAt).toBeNull();

    await truncateAll();
    const adminOrg = await seedOrg({ orgId: "org-ad", role: "admin" });
    const adminKey = await seedApiKey({
      orgId: adminOrg.orgId,
      userId: adminOrg.userId,
      id: "key-ad",
      name: "Key AD",
    });
    loginAs({ userId: adminOrg.userId, organizationId: adminOrg.orgId });

    const okRes = await apiKeysRouter.request(`/${adminKey.id}/revoke`, {
      method: "POST",
      headers: JSON_HEADERS,
    });
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ success: true });

    const revoked = await db.query.organizationApiKey.findFirst({
      where: eq(organizationApiKey.id, adminKey.id),
    });
    expect(revoked?.revokedAt).not.toBeNull();
    expect(revoked?.revokedBy).toBe(adminOrg.userId);
  });

  it("REQ-AK-003: revoke of another org's key -> 404, no cross-tenant revoke", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const bKey = await seedApiKey({
      orgId: orgB.orgId,
      userId: orgB.userId,
      id: "key-b",
      name: "Key B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await apiKeysRouter.request(`/${bKey.id}/revoke`, {
      method: "POST",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);

    const bKeyAfter = await db.query.organizationApiKey.findFirst({
      where: eq(organizationApiKey.id, bKey.id),
    });
    expect(bKeyAfter?.revokedAt).toBeNull();
    expect(bKeyAfter?.revokedBy).toBeNull();
  });

  it("REQ-AK-004: GET / unauthenticated -> 401", async () => {
    logout();
    const res = await apiKeysRouter.request("/", { headers: JSON_HEADERS });
    expect(res.status).toBe(401);
  });

  it("happy-path: admin mints a key (201) then GET / lists it (round-trip persists)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const mintRes = await apiKeysRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name: "CI integration key" }),
    });

    expect(mintRes.status).toBe(201);
    const minted = await mintRes.json();
    expect(typeof minted.secret).toBe("string");
    expect(minted.secret.length).toBeGreaterThan(0);
    expect(minted.key.name).toBe("CI integration key");
    const mintedId: string = minted.key.id;

    const persisted = await db.query.organizationApiKey.findFirst({
      where: eq(organizationApiKey.id, mintedId),
    });
    expect(persisted?.organizationId).toBe(org.orgId);
    expect(persisted?.name).toBe("CI integration key");
    expect(persisted?.keyHash).not.toBe(minted.secret);

    const listRes = await apiKeysRouter.request("/", { headers: JSON_HEADERS });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    const ids: string[] = listBody.data.map((k: { id: string }) => k.id);
    expect(ids).toContain(mintedId);
    expect(listBody.data[0]).not.toHaveProperty("keyHash");
    expect(listBody.data[0]).not.toHaveProperty("secret");
  });
});

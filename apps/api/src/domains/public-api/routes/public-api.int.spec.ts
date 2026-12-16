import { beforeEach, describe, expect, it } from "vitest";
import { publicApiRouter } from "./public-api";
import { createApiKeySecret } from "../../../lib/api-keys";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedApiKey,
  seedCustomer,
  seedOrg,
} from "../../../../test/integration/seed";

describe("publicApiRouter (v1) — real DB, api-key auth cut-line invariants", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-PAPI-001: GET /customers returns only the key's org — org-B absent by name and id", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const orgB = await seedOrg({ orgId: "org-b" });

    const { rawKey } = await seedApiKey({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      keyId: "key-a",
      scopes: ["customers:read"],
    });

    const idA = await seedCustomer({
      labOrganizationId: orgA.orgId,
      name: "Cliente Org A",
      taxId: "11111111000111",
    });
    const idB = await seedCustomer({
      labOrganizationId: orgB.orgId,
      name: "Cliente Org B (leak canary)",
      taxId: "22222222000122",
    });

    const res = await publicApiRouter.request("/customers?limit=100", {
      headers: { authorization: `Bearer ${rawKey}` },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const names = body.data.map((row: { name: string }) => row.name);
    const ids = body.data.map((row: { id: number }) => row.id);

    expect(names).toContain("Cliente Org A");
    expect(ids).toContain(idA);

    expect(names).not.toContain("Cliente Org B (leak canary)");
    expect(ids).not.toContain(idB);

    expect(body.data).toHaveLength(1);
  });

  it("REQ-PAPI-002: no Authorization → 401; valid-format unknown key → 401", async () => {
    await seedOrg({ orgId: "org-a" });

    const resNoAuth = await publicApiRouter.request("/customers");
    expect(resNoAuth.status).toBe(401);
    expect(await resNoAuth.text()).toContain("ausente");

    const { key: unknownKey } = createApiKeySecret();
    const resUnknown = await publicApiRouter.request("/customers", {
      headers: { authorization: `Bearer ${unknownKey}` },
    });
    expect(resUnknown.status).toBe(401);
    expect(await resUnknown.text()).toContain("inválida");
  });

  it("REQ-PAPI-003: key without customers:read → 403; key with the scope → 200", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });

    const { rawKey: keyNoScope } = await seedApiKey({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      keyId: "key-no-scope",
      scopes: ["assets:read"],
    });
    const resNoScope = await publicApiRouter.request("/customers", {
      headers: { authorization: `Bearer ${keyNoScope}` },
    });
    expect(resNoScope.status).toBe(403);
    expect(await resNoScope.text()).toContain("customers:read");

    const { rawKey: keyWithScope } = await seedApiKey({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      keyId: "key-with-scope",
      scopes: ["customers:read"],
    });
    const resWithScope = await publicApiRouter.request("/customers", {
      headers: { authorization: `Bearer ${keyWithScope}` },
    });
    expect(resWithScope.status).toBe(200);
  });

  it("happy-path: returns org-A's customer in the documented response shape", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      organizationId: orgA.orgId,
      createdBy: orgA.userId,
      keyId: "key-a",
      scopes: ["customers:read"],
    });

    const customerId = await seedCustomer({
      labOrganizationId: orgA.orgId,
      name: "Acme Metrologia",
      taxId: "33333333000133",
    });

    const res = await publicApiRouter.request("/customers", {
      headers: { "x-api-key": rawKey },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.page).toBe(1);
    expect(body.limit).toBe(20);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data).toHaveLength(1);

    const [row] = body.data;
    expect(row.id).toBe(customerId);
    expect(row.name).toBe("Acme Metrologia");
    expect(row.identifiers).toEqual([
      expect.objectContaining({
        scheme: "BR_CNPJ",
        value: "33333333000133",
        isPrimary: true,
      }),
    ]);
    expect(Object.keys(row).sort()).toEqual(
      [
        "createdAt",
        "email",
        "id",
        "identifiers",
        "name",
        "phone",
        "updatedAt",
      ].sort(),
    );
  });
});

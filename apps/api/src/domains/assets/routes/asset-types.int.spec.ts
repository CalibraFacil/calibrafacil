import { beforeEach, describe, expect, it } from "vitest";
import { assetTypesRouter } from "./asset-types";
import { db } from "@calibra-facil/db";
import { assetType, organization } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = {
  "content-type": "application/json",
  host: "dev-api.calibrafacil.com",
};

const ONE_FIELD = [
  { key: "resolution", label: "Resolução", type: "number", required: true },
];

function createBody(overrides?: {
  name?: string;
  slug?: string;
  description?: string;
}) {
  return JSON.stringify({
    name: overrides?.name ?? "Balança de Teste",
    slug: overrides?.slug ?? "balanca-teste",
    description: overrides?.description ?? "Tipo de ativo de teste",
    definition: ONE_FIELD,
  });
}

async function seedAssetType(params: {
  name: string;
  slug: string;
}): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({ name: params.name, slug: params.slug, definition: ONE_FIELD })
    .returning({ id: assetType.id });
  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

describe("assetTypesRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-AT-001: GET / exposes the GLOBAL asset-type catalog to every authed org (shared, not tenant-scoped)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    await seedOrg({ orgId: "org-b", role: "admin" });

    await seedAssetType({ name: "Type Alpha", slug: "type-alpha" });
    await seedAssetType({ name: "Type Beta", slug: "type-beta" });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await assetTypesRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const slugs = body.data.map((t: { slug: string }) => t.slug);
    expect(slugs).toContain("type-alpha");
    expect(slugs).toContain("type-beta");
    expect(body.data).toHaveLength(2);
  });

  it("REQ-AT-001b: POST / from a CLIENT org -> 404 (write routes removed)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });

    await db
      .update(organization)
      .set({ type: "CLIENT" })
      .where(eq(organization.id, orgA.orgId));

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await assetTypesRouter.request("/", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
      body: createBody({ slug: "client-blocked" }),
    });

    expect(res.status).toBe(404);

    const rows = await db
      .select()
      .from(assetType)
      .where(eq(assetType.slug, "client-blocked"));
    expect(rows).toHaveLength(0);
  });

  it("REQ-SEC-AT-001: POST / as LAB admin -> 404 (write routes removed), nothing persisted", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await assetTypesRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: createBody(),
    });
    expect(res.status).toBe(404);

    const rows = await db
      .select()
      .from(assetType)
      .where(eq(assetType.slug, "balanca-teste"));
    expect(rows).toHaveLength(0);
  });

  it("REQ-SEC-AT-001: PUT /:id and DELETE /:id as LAB admin -> 404, row untouched", async () => {
    const org = await seedOrg({ orgId: "org-1", role: "admin" });
    const typeId = await seedAssetType({
      name: "Paquímetro",
      slug: "paquimetro",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const put = await assetTypesRouter.request(`/${typeId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name: "Hacked" }),
    });
    expect(put.status).toBe(404);

    const del = await assetTypesRouter.request(`/${typeId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });
    expect(del.status).toBe(404);

    const [row] = await db
      .select()
      .from(assetType)
      .where(eq(assetType.id, typeId));
    expect(row?.name).toBe("Paquímetro");
  });

  it("REQ-AT-003: unauthenticated POST / -> 404 (route removed; nothing persisted)", async () => {
    logout();
    const res = await assetTypesRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: createBody(),
    });
    expect(res.status).toBe(404);

    const rows = await db
      .select()
      .from(assetType)
      .where(eq(assetType.slug, "balanca-teste"));
    expect(rows).toHaveLength(0);
  });

  it("REQ-AT-003: unauthenticated GET / -> 401 and serves no catalog data", async () => {
    await seedAssetType({ name: "Secret Type", slug: "secret-type" });

    logout();
    const res = await assetTypesRouter.request("/", { headers: JSON_HEADERS });

    expect(res.status).toBe(401);
    const text = await res.text();
    expect(text).not.toContain("secret-type");
  });

  it("REQ-AT-004: N/A — asset_type is a GLOBAL catalog (no unitId / no organizationId column)", async () => {
    const cols = Object.keys(assetType);
    expect(cols).not.toContain("unitId");
    expect(cols).not.toContain("organizationId");
  });

  it("happy path (read-only): a seeded type round-trips through GET /:id", async () => {
    const adminOrg = await seedOrg({ orgId: "org-admin", role: "admin" });
    const typeId = await seedAssetType({
      name: "Balança de Teste",
      slug: "balanca-teste",
    });

    loginAs({ userId: adminOrg.userId, organizationId: adminOrg.orgId });
    const res = await assetTypesRouter.request(`/${typeId}`, {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(adminOrg.unitId),
      },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.slug).toBe("balanca-teste");
    expect(body.definition).toEqual(ONE_FIELD);
  });
});

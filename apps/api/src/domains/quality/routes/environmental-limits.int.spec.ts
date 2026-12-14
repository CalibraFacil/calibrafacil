import { beforeEach, describe, expect, it } from "vitest";
import { environmentalLimitsRouter } from "./environmental-limits";
import { db } from "@calibra-facil/db";
import {
  environmentalLimits,
  organizationUnit,
  assetType,
} from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedAssetType(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({
      name: `Type ${slug}`,
      slug,
      definition: [],
    })
    .returning({ id: assetType.id });

  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

async function seedEnvLimit(params: {
  organizationId: string;
  unitId: number;
  assetTypeId?: number | null;
  temperatureMin?: number;
  temperatureMax?: number;
  updatedBy: string;
}): Promise<number> {
  const [row] = await db
    .insert(environmentalLimits)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      assetTypeId: params.assetTypeId ?? null,
      temperatureMin: params.temperatureMin ?? 18,
      temperatureMax: params.temperatureMax ?? 25,
      humidityMin: 40,
      humidityMax: 60,
      pressureMin: 980,
      pressureMax: 1040,
      updatedBy: params.updatedBy,
    })
    .returning({ id: environmentalLimits.id });

  if (!row) throw new Error("seedEnvLimit: insert failed");
  return row.id;
}

async function seedExtraUnit(params: {
  organizationId: string;
  name: string;
  slug: string;
  createdBy: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(organizationUnit)
      .values({
        organizationId: params.organizationId,
        name: params.name,
        slug: params.slug,
        status: "ACTIVE",
        isDefault: false,
        createdBy: params.createdBy,
      })
      .returning({ id: organizationUnit.id }),
  );

  if (!row) throw new Error("seedExtraUnit: insert failed");
  return row.id;
}

describe("environmentalLimitsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-EL-001: GET / returns only the authenticated org's limits (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeA = await seedAssetType("env-type-a-001");
    const typeB = await seedAssetType("env-type-b-001");

    await seedEnvLimit({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      assetTypeId: typeA,
      temperatureMax: 22.5,
      updatedBy: orgA.userId,
    });
    await seedEnvLimit({
      organizationId: orgB.orgId,
      unitId: orgA.unitId,
      assetTypeId: typeB,
      temperatureMax: 99.9,
      updatedBy: orgB.userId,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await environmentalLimitsRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.limits)).toBe(true);
    expect(body.limits).toHaveLength(1);
    const assetTypeIds = body.limits.map(
      (l: { assetTypeId: number | null }) => l.assetTypeId,
    );
    expect(assetTypeIds).toContain(typeA);
    expect(assetTypeIds).not.toContain(typeB);
    const maxes = body.limits.map(
      (l: { temperatureMax: number | null }) => l.temperatureMax,
    );
    expect(maxes).toContain(22.5);
    expect(maxes).not.toContain(99.9);
  });

  it("REQ-EL-002: PUT / as role=member -> 403 (requireUnitOperationalSettingsManager denies non-managers)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const typeId = await seedAssetType("env-type-rbac-002");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await environmentalLimitsRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        assetTypeId: typeId,
        temperatureMin: 18,
        temperatureMax: 25,
        humidityMin: 40,
        humidityMax: 60,
        pressureMin: 980,
        pressureMax: 1040,
      }),
    });

    expect(res.status).toBe(403);

    const rows = await db
      .select()
      .from(environmentalLimits)
      .where(eq(environmentalLimits.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("REQ-EL-002: PUT / as role=admin -> 200 and persists the limit (re-queried from DB)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("env-type-rbac-002b");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await environmentalLimitsRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        assetTypeId: typeId,
        temperatureMin: 19,
        temperatureMax: 23,
        humidityMin: 45,
        humidityMax: 55,
        pressureMin: 990,
        pressureMax: 1030,
      }),
    });

    expect(res.status).toBe(200);
    const created = await res.json();
    expect(created.data.organizationId).toBe(org.orgId);
    expect(created.data.unitId).toBe(org.unitId);
    expect(created.data.assetTypeId).toBe(typeId);

    const rows = await db
      .select()
      .from(environmentalLimits)
      .where(
        and(
          eq(environmentalLimits.organizationId, org.orgId),
          eq(environmentalLimits.unitId, org.unitId),
          eq(environmentalLimits.assetTypeId, typeId),
        ),
      );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.temperatureMin).toBe(19);
    expect(rows[0]?.temperatureMax).toBe(23);
    expect(rows[0]?.updatedBy).toBe(org.userId);
  });

  it("REQ-EL-003: GET / unauthenticated -> 401", async () => {
    logout();
    const res = await environmentalLimitsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-EL-003: PUT / unauthenticated -> 401 (no write without a session)", async () => {
    logout();
    const res = await environmentalLimitsRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        assetTypeId: null,
        temperatureMin: 18,
        temperatureMax: 25,
        humidityMin: 40,
        humidityMax: 60,
        pressureMin: 980,
        pressureMax: 1040,
      }),
    });
    expect(res.status).toBe(401);
  });

  it("REQ-EL-004: GET scoped to unit-A excludes unit-B limits (unit isolation)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const unitB = await seedExtraUnit({
      organizationId: org.orgId,
      name: "Branch",
      slug: "branch",
      createdBy: org.userId,
    });

    const typeA = await seedAssetType("env-type-unit-a-004");
    const typeB = await seedAssetType("env-type-unit-b-004");

    await seedEnvLimit({
      organizationId: org.orgId,
      unitId: org.unitId,
      assetTypeId: typeA,
      temperatureMax: 21.1,
      updatedBy: org.userId,
    });
    await seedEnvLimit({
      organizationId: org.orgId,
      unitId: unitB,
      assetTypeId: typeB,
      temperatureMax: 88.8,
      updatedBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await environmentalLimitsRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.unit.unitId).toBe(org.unitId);
    const assetTypeIds = body.limits.map(
      (l: { assetTypeId: number | null }) => l.assetTypeId,
    );
    expect(assetTypeIds).toContain(typeA);
    expect(assetTypeIds).not.toContain(typeB);
    const maxes = body.limits.map(
      (l: { temperatureMax: number | null }) => l.temperatureMax,
    );
    expect(maxes).toContain(21.1);
    expect(maxes).not.toContain(88.8);
  });

  it("core: PUT create -> GET read round-trips for the same org+unit", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("env-type-roundtrip");

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const putRes = await environmentalLimitsRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        assetTypeId: typeId,
        temperatureMin: 20,
        temperatureMax: 24,
        humidityMin: 50,
        humidityMax: 65,
        pressureMin: 1000,
        pressureMax: 1020,
      }),
    });
    expect(putRes.status).toBe(200);

    const getRes = await environmentalLimitsRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });
    expect(getRes.status).toBe(200);
    const body = await getRes.json();
    expect(body.limits).toHaveLength(1);
    const limit = body.limits[0];
    expect(limit.assetTypeId).toBe(typeId);
    expect(limit.assetTypeName).toBe("Type env-type-roundtrip");
    expect(limit.temperatureMin).toBe(20);
    expect(limit.temperatureMax).toBe(24);
    expect(limit.humidityMin).toBe(50);
    expect(limit.humidityMax).toBe(65);
    expect(limit.pressureMin).toBe(1000);
    expect(limit.pressureMax).toBe(1020);
  });
});

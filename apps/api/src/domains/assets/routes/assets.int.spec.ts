import { beforeEach, describe, expect, it } from "vitest";
import { assetsRouter } from "./assets";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  customer,
  organization,
  assetAuditLog,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

const LEGAL_REGULATED = {
  kind: "fixed_months",
  valueMonths: 24,
  anchor: "last_verification",
  regulationReference: "Portaria Inmetro nº 124/2022",
  operationalizedByDelegate: false,
};

const LEGAL_FROM_INSTALL = {
  kind: "max_months_from_install",
  valueMonths: 84,
  anchor: "install_year",
  regulationReference: "Portaria Inmetro nº 155/2022",
  operationalizedByDelegate: false,
};

async function seedClientOrg(clientOrgId: string): Promise<void> {
  const now = new Date("2026-01-01T00:00:00.000Z");
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client Org ${clientOrgId}`,
      slug: clientOrgId,
      createdAt: now,
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
}

async function seedCustomer(params: {
  labOrganizationId: string;
  name?: string;
}): Promise<number> {
  const clientOrgId = `client-org-for-${params.labOrganizationId}-${Date.now()}`;
  await seedClientOrg(clientOrgId);

  const [row] = await db
    .insert(customer)
    .values({
      name: params.name ?? `Customer of ${params.labOrganizationId}`,
      authOrganizationId: clientOrgId,
      labOrganizationId: params.labOrganizationId,
    })
    .returning({ id: customer.id });

  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedAssetType(slug?: string): Promise<number> {
  const uniqueSlug = slug ?? `test-type-${Date.now()}`;
  const [row] = await db
    .insert(assetType)
    .values({
      name: "Test Instrument",
      slug: uniqueSlug,
      definition: [],
    })
    .returning({ id: assetType.id });

  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

async function seedAsset(params: {
  unitId: number;
  customerId: number;
  assetTypeId: number;
  tag: string;
  name?: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.unitId,
        customerId: params.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        assetTypeId: params.assetTypeId,
        name: params.name ?? "Test Asset",
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
        status: "ACTIVE",
        metrologyRegime: "INDUSTRIAL",
      })
      .returning({ id: asset.id }),
  );

  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

describe("assetsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-ASSET-01: GET / returns only the authenticated org's assets (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-iso-01");
    const customerA = await seedCustomer({
      labOrganizationId: orgA.orgId,
      name: "Cust A",
    });
    const customerB = await seedCustomer({
      labOrganizationId: orgB.orgId,
      name: "Cust B",
    });

    await seedAsset({
      unitId: orgA.unitId,
      customerId: customerA,
      assetTypeId: typeId,
      tag: "TAG-A1",
      name: "Asset A",
    });
    await seedAsset({
      unitId: orgB.unitId,
      customerId: customerB,
      assetTypeId: typeId,
      tag: "TAG-B1",
      name: "Asset B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await assetsRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const tags = body.data.map((a: { tag: string }) => a.tag);
    expect(tags).toContain("TAG-A1");
    expect(tags).not.toContain("TAG-B1");
    expect(body.pagination.total).toBe(1);
  });

  it("REQ-ASSET-02: GET /:id of another org's asset leaks no data (cross-tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-iso-02");
    const customerB = await seedCustomer({
      labOrganizationId: orgB.orgId,
      name: "Cust B",
    });
    const assetBId = await seedAsset({
      unitId: orgB.unitId,
      customerId: customerB,
      assetTypeId: typeId,
      tag: "TAG-B-CROSS",
      name: "Org B Asset",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await assetsRouter.request(`/${assetBId}`, {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).not.toHaveProperty("name");
    expect(body).not.toHaveProperty("tag");
  });

  it("REQ-ASSET-03: POST / as role=member -> 403 (equipment:create not granted to member)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const typeId = await seedAssetType("type-iso-03");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request("/", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        customerId: cid,
        assetTypeId: typeId,
        name: "Blocked Asset",
        serialNumber: "SN-BLOCKED",
        tag: "TAG-BLOCKED",
      }),
    });

    expect(res.status).toBe(403);
  });

  it("REQ-ASSET-04: POST / as admin -> 201, persists org/unit-scoped asset + audit log entry", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-iso-04");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request("/", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        customerId: cid,
        assetTypeId: typeId,
        name: "New Asset",
        serialNumber: "SN-NEW-001",
        tag: "TAG-NEW-001",
      }),
    });

    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.name).toBe("New Asset");
    expect(created.tag).toBe("TAG-NEW-001");
    expect(created.unitId).toBe(org.unitId);

    const logs = await db
      .select()
      .from(assetAuditLog)
      .where(eq(assetAuditLog.assetId, created.id));
    expect(logs).toHaveLength(1);
    expect(logs[0]?.action).toBe("create");
    expect(logs[0]?.performedBy).toBe(org.userId);
  });

  it("REQ-ASSET-05: Unit-scope — asset in unit-B is excluded when requesting with unit-A header", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    const { organizationUnit } = await import("@calibra-facil/db/schema");
    const [unitB] = await withStatusRepair((tx) =>
      tx
        .insert(organizationUnit)
        .values({
          organizationId: org.orgId,
          name: "Branch",
          slug: "branch",
          status: "ACTIVE",
          isDefault: false,
          createdBy: org.userId,
        })
        .returning({ id: organizationUnit.id }),
    );

    if (!unitB) throw new Error("failed to seed unit B");

    const typeId = await seedAssetType("type-iso-05");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });

    await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-UNIT-A",
      name: "Unit-A Asset",
    });
    await seedAsset({
      unitId: unitB.id,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-UNIT-B",
      name: "Unit-B Asset",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const tags = body.data.map((a: { tag: string }) => a.tag);
    expect(tags).toContain("TAG-UNIT-A");
    expect(tags).not.toContain("TAG-UNIT-B");
  });

  it("REQ-ASSET-06: GET / unauthenticated -> 401", async () => {
    logout();
    const res = await assetsRouter.request("/", { headers: JSON_HEADERS });
    expect(res.status).toBe(401);
  });

  it("REQ-MLR-030 [HIGH]: lab LEGAL write persists the regulated period + derives next_legal_verification_date, and leaves the customer interval (Track 1) untouched", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-mlr-030");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-MLR-030",
    });

    await db
      .update(asset)
      .set({
        calibrationIntervalMonths: 12,
        intervalSetBy: "customer_confirmed",
        nextCalibrationDate: new Date("2025-01-15T00:00:00.000Z"),
        lastCalibrationDate: new Date("2024-01-15T00:00:00.000Z"),
      })
      .where(eq(asset.id, assetId));

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_REGULATED,
      }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.metrologyRegime).toBe("LEGAL");
    expect(row?.regulatedInterval).toMatchObject({
      kind: "fixed_months",
      valueMonths: 24,
      regulationReference: "Portaria Inmetro nº 124/2022",
    });
    expect(row?.nextLegalVerificationDate?.toISOString().slice(0, 10)).toBe(
      "2026-01-15",
    );
    expect(row?.calibrationIntervalMonths).toBe(12);
    expect(row?.intervalSetBy).toBe("customer_confirmed");
    expect(row?.nextCalibrationDate?.toISOString().slice(0, 10)).toBe(
      "2025-01-15",
    );
  });

  it("REQ-POLISH-002 [HIGH]: a LEGAL PUT with a malformed regulatedInterval -> 400 and writes NO Track-2 columns (no partial write)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-polish-002");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-POLISH-002",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    async function readAsset() {
      const [row] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, assetId))
        .limit(1);
      return row;
    }

    const emptyReference = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        metrologyRegime: "LEGAL",
        regulatedInterval: {
          kind: "fixed_months",
          valueMonths: 24,
          anchor: "last_verification",
          regulationReference: "",
          operationalizedByDelegate: false,
        },
      }),
    });
    expect(emptyReference.status).toBe(400);
    const afterEmptyReference = await readAsset();
    expect(afterEmptyReference?.regulatedInterval).toBeNull();
    expect(afterEmptyReference?.nextLegalVerificationDate).toBeNull();

    const outOfRange = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        metrologyRegime: "LEGAL",
        regulatedInterval: {
          kind: "fixed_months",
          valueMonths: 999,
          anchor: "last_verification",
          regulationReference: "Portaria Inmetro nº 124/2022",
          operationalizedByDelegate: false,
        },
      }),
    });
    expect(outOfRange.status).toBe(400);
    const afterOutOfRange = await readAsset();
    expect(afterOutOfRange?.regulatedInterval).toBeNull();
    expect(afterOutOfRange?.nextLegalVerificationDate).toBeNull();
  });

  it("REQ-MLR-031 [HIGH]: switching to INDUSTRIAL clears the regulated period (Track 2) and keeps the customer interval (Track 1)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-mlr-031");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-MLR-031",
    });

    await db
      .update(asset)
      .set({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_REGULATED,
        nextLegalVerificationDate: new Date("2026-01-15T00:00:00.000Z"),
        calibrationIntervalMonths: 12,
        intervalSetBy: "customer_confirmed",
      })
      .where(eq(asset.id, assetId));

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ metrologyRegime: "INDUSTRIAL" }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.metrologyRegime).toBe("INDUSTRIAL");
    expect(row?.regulatedInterval).toBeNull();
    expect(row?.nextLegalVerificationDate).toBeNull();
    expect(row?.calibrationIntervalMonths).toBe(12);
    expect(row?.intervalSetBy).toBe("customer_confirmed");
  });

  it("REQ-MLR-032 [HIGH]: a regime / regulated-interval change writes an asset_audit_log row", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-mlr-032");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-MLR-032",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_REGULATED,
      }),
    });
    expect(res.status).toBe(200);

    const logs = await db
      .select()
      .from(assetAuditLog)
      .where(eq(assetAuditLog.assetId, assetId));
    const updateLog = logs.find((l) => l.action === "update");
    expect(updateLog).toBeTruthy();
    expect(updateLog?.performedBy).toBe(org.userId);
    expect(updateLog?.changes).toHaveProperty("metrologyRegime");
  });

  it("REQ-INSTALL-002/004 [HIGH]: lab creates a LEGAL asset with max_months_from_install + installed_at -> next_legal_verification_date = installed + valueMonths", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-install-002");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request("/", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        customerId: cid,
        assetTypeId: typeId,
        name: "Hidrômetro",
        serialNumber: "SN-INSTALL-002",
        tag: "TAG-INSTALL-002",
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_FROM_INSTALL,
        installedAt: "2020-03-01T00:00:00.000Z",
      }),
    });
    expect(res.status).toBe(201);
    const created = await res.json();

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, created.id))
      .limit(1);
    expect(row?.installedAt?.toISOString()).toBe("2020-03-01T00:00:00.000Z");
    expect(row?.nextLegalVerificationDate?.toISOString().slice(0, 10)).toBe(
      "2027-03-01",
    );
  });

  it("REQ-INSTALL-003 [HIGH]: a LEGAL max_months_from_install asset with installed_at null leaves next_legal_verification_date null (no fabricated date)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-install-003");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-INSTALL-003",
    });

    await db
      .update(asset)
      .set({ lastCalibrationDate: new Date("2024-01-15T00:00:00.000Z") })
      .where(eq(asset.id, assetId));

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_FROM_INSTALL,
      }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.installedAt).toBeNull();
    expect(row?.nextLegalVerificationDate).toBeNull();
  });

  it("REQ-INSTALL-002/004 [HIGH]: PUT setting installed_at on a LEGAL max_months_from_install asset derives the date", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-install-002b");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-INSTALL-002B",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_FROM_INSTALL,
        installedAt: "2018-06-10T00:00:00.000Z",
      }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.installedAt?.toISOString()).toBe("2018-06-10T00:00:00.000Z");
    expect(row?.nextLegalVerificationDate?.toISOString().slice(0, 10)).toBe(
      "2025-06-10",
    );
  });

  it("REQ-INSTALL-002 [HIGH]: PUT setting ONLY installed_at on an existing LEGAL max_months_from_install asset re-derives next_legal_verification_date", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-install-002c");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-INSTALL-002C",
    });
    await db
      .update(asset)
      .set({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_FROM_INSTALL,
        nextLegalVerificationDate: null,
      })
      .where(eq(asset.id, assetId));

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ installedAt: "2020-03-01T00:00:00.000Z" }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.installedAt?.toISOString()).toBe("2020-03-01T00:00:00.000Z");
    expect(row?.nextLegalVerificationDate?.toISOString().slice(0, 10)).toBe(
      "2027-03-01",
    );
  });

  it("REQ-INSTALL-002 regression: a non-regime update (name only) preserves a LEGAL asset's regime + regulated interval", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-install-regime");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-INSTALL-REGIME",
    });
    await db
      .update(asset)
      .set({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_FROM_INSTALL,
      })
      .where(eq(asset.id, assetId));

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ name: "Renamed" }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.name).toBe("Renamed");
    expect(row?.metrologyRegime).toBe("LEGAL");
    expect(row?.regulatedInterval).toMatchObject({
      kind: "max_months_from_install",
    });
  });

  it("REQ-MLR-033 [HIGH]: PUT a regime / regulated-interval change as role=member -> 403 (equipment:update not granted)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const typeId = await seedAssetType("type-mlr-033");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "TAG-MLR-033",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${assetId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        metrologyRegime: "LEGAL",
        regulatedInterval: LEGAL_REGULATED,
      }),
    });
    expect(res.status).toBe(403);
  });

  it("REQ-SEC-TAG-002/003a: POST / with a tag already used in the SAME org → tag conflict (org-scoped check)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-sec-post-same");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "DASH-SAME",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request("/", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({
        customerId: cid,
        assetTypeId: typeId,
        name: "Dup Asset",
        serialNumber: "SN-DUP",
        tag: "DASH-SAME",
      }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Tag já está em uso");
  });

  it("REQ-SEC-TAG-002/003a: PUT /:id changing to a tag already used in the SAME org → tag conflict (org-scoped check)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-sec-put-same");
    const cid = await seedCustomer({ labOrganizationId: org.orgId });
    const editableId = await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "DASH-T1",
    });
    await seedAsset({
      unitId: org.unitId,
      customerId: cid,
      assetTypeId: typeId,
      tag: "DASH-T2",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await assetsRouter.request(`/${editableId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ tag: "DASH-T2" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Tag ja esta em uso");
  });

  it("REQ-SEC-TAG-001: POST / with a tag used ONLY by another org → 201 (both orgs hold the tag)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const typeB = await seedAssetType("type-sec-post-xorg-b");
    const cidB = await seedCustomer({ labOrganizationId: orgB.orgId });
    await seedAsset({
      unitId: orgB.unitId,
      customerId: cidB,
      assetTypeId: typeB,
      tag: "DASH-SHARED-POST",
    });

    const typeA = await seedAssetType("type-sec-post-xorg-a");
    const cidA = await seedCustomer({ labOrganizationId: orgA.orgId });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await assetsRouter.request("/", {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
      body: JSON.stringify({
        customerId: cidA,
        assetTypeId: typeA,
        name: "Org A Asset",
        serialNumber: "SN-A-XORG",
        tag: "DASH-SHARED-POST",
      }),
    });

    expect(res.status).toBe(201);

    const holders = await db
      .select({
        customerId: asset.customerId,
        labOrganizationId: asset.labOrganizationId,
      })
      .from(asset)
      .where(eq(asset.tag, "DASH-SHARED-POST"));
    expect(holders).toHaveLength(2);
    expect(holders.map((h) => h.customerId).sort()).toEqual(
      [cidA, cidB].sort(),
    );
    const orgAHolder = holders.find((h) => h.customerId === cidA);
    expect(orgAHolder?.labOrganizationId).toBe(orgA.orgId);
  });

  it("REQ-SEC-TAG-001: PUT /:id changing to a tag used ONLY by another org → 200 (per-org tag namespace)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const typeB = await seedAssetType("type-sec-put-xorg-b");
    const cidB = await seedCustomer({ labOrganizationId: orgB.orgId });
    await seedAsset({
      unitId: orgB.unitId,
      customerId: cidB,
      assetTypeId: typeB,
      tag: "DASH-SHARED-PUT",
    });

    const typeA = await seedAssetType("type-sec-put-xorg-a");
    const cidA = await seedCustomer({ labOrganizationId: orgA.orgId });
    const editableId = await seedAsset({
      unitId: orgA.unitId,
      customerId: cidA,
      assetTypeId: typeA,
      tag: "DASH-A-PUT",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await assetsRouter.request(`/${editableId}`, {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
      body: JSON.stringify({ tag: "DASH-SHARED-PUT" }),
    });

    expect(res.status).toBe(200);

    const [orgARow] = await db
      .select({ tag: asset.tag })
      .from(asset)
      .where(eq(asset.id, editableId))
      .limit(1);
    expect(orgARow?.tag).toBe("DASH-SHARED-PUT");
    const holders = await db
      .select({ id: asset.id })
      .from(asset)
      .where(eq(asset.tag, "DASH-SHARED-PUT"));
    expect(holders).toHaveLength(2);
  });
});

describe("assetsRouter — intake search across customers", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("finds instruments of every customer of the lab, with the customer and the open OS, and never another lab's", async () => {
    const lab = await seedOrg({ orgId: "org-intake", role: "operator" });
    const otherLab = await seedOrg({ orgId: "org-elsewhere", role: "admin" });
    const typeId = await seedAssetType("type-intake");
    const dairy = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Laticínios Coxilha",
    });
    const mill = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Moinho Sul",
    });
    const foreign = await seedCustomer({
      labOrganizationId: otherLab.orgId,
      name: "Outro Laticínio",
    });
    const inLab = await seedAsset({
      unitId: lab.unitId,
      customerId: dairy,
      assetTypeId: typeId,
      tag: "LCB-BAL-001",
      name: "Balança Ohaus",
    });
    await seedAsset({
      unitId: lab.unitId,
      customerId: mill,
      assetTypeId: typeId,
      tag: "MS-BAL-001",
      name: "Balança Filizola",
    });
    await seedAsset({
      unitId: otherLab.unitId,
      customerId: foreign,
      assetTypeId: typeId,
      tag: "OL-BAL-001",
      name: "Balança Toledo",
    });
    await withStatusRepair((tx) =>
      tx.insert(serviceOrder).values({
        organizationId: lab.orgId,
        unitId: lab.unitId,
        serviceOrderNumber: "OS-2026-000003",
        customerId: dairy,
        assetId: inLab,
        openedByUserId: lab.userId,
        claimedDefect: "Display oscila",
        intakeCondition: "Riscos leves",
        status: "under_evaluation",
      }),
    );

    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const res = await assetsRouter.request("/intake-search?query=bal", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.map((match: { tag: string }) => match.tag).sort()).toEqual(
      ["LCB-BAL-001", "MS-BAL-001"],
    );
    const dairyMatch = body.data.find(
      (match: { tag: string }) => match.tag === "LCB-BAL-001",
    );
    expect(dairyMatch.customerName).toBe("Laticínios Coxilha");
    expect(dairyMatch.openServiceOrder).toMatchObject({
      serviceOrderNumber: "OS-2026-000003",
      status: "under_evaluation",
    });
    expect(
      body.data.find((match: { tag: string }) => match.tag === "MS-BAL-001")
        .openServiceOrder,
    ).toBeNull();

    const byCustomer = await assetsRouter.request(
      "/intake-search?query=moinho",
      { headers: JSON_HEADERS },
    );
    expect(
      (await byCustomer.json()).data.map((match: { tag: string }) => match.tag),
    ).toEqual(["MS-BAL-001"]);

    const exactFirst = await assetsRouter.request(
      "/intake-search?query=ms-bal-001",
      { headers: JSON_HEADERS },
    );
    expect((await exactFirst.json()).data[0].tag).toBe("MS-BAL-001");
  });
});

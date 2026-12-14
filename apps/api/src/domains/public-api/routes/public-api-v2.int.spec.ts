import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changeJobBeforeNextTransaction } from "../../../../test/integration/job-cas";
import { setJobStatus } from "../../../../test/integration/job-fixtures";
import { organizationOf } from "../../../../test/integration/organization-of";
import { publicApiV2Router } from "./public-api-v2";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetAuditLog,
  assetType,
  calibrationJob,
  customer,
  jobAuditLog,
  organization,
  organizationApiKey,
} from "@calibra-facil/db/schema";
import { eq, inArray, sql } from "drizzle-orm";
import type { JobStatus } from "@calibra-facil/db/schema";
import { createApiKeySecret } from "../../../lib/api-keys";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import {
  seedExtraMember,
  seedJobForOrg,
} from "../../../../test/integration/tenant-refs";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

type SeededKey = {
  rawKey: string;
  keyId: string;
};

async function seedApiKey(params: {
  orgId: string;
  userId: string;
  keyId: string;
  scopes: string[];
  revokedAt?: Date;
}): Promise<SeededKey> {
  const { key, keyPrefix, keyHash } = createApiKeySecret();
  await db.insert(organizationApiKey).values({
    id: params.keyId,
    organizationId: params.orgId,
    name: `Test key ${params.keyId}`,
    keyPrefix,
    keyHash,
    scopes: params.scopes,
    createdBy: params.userId,
    revokedAt: params.revokedAt ?? null,
  });
  return { rawKey: key, keyId: params.keyId };
}

async function seedCustomer(params: {
  labOrgId: string;
  clientOrgId: string;
  name: string;
}): Promise<number> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: params.clientOrgId,
      name: `Client Org ${params.clientOrgId}`,
      slug: params.clientOrgId,
      type: "CLIENT",
      status: "ACTIVE",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    }),
  );

  const [row] = await db
    .insert(customer)
    .values({
      name: params.name,
      authOrganizationId: params.clientOrgId,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customer.id });

  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedAssetTypeRow(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({ name: "Test Instrument", slug, definition: [] })
    .returning({ id: assetType.id });
  if (!row) throw new Error("seedAssetTypeRow: insert failed");
  return row.id;
}

async function seedAssetRow(params: {
  unitId: number;
  customerId: number;
  assetTypeId: number;
  tag: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.unitId,
        customerId: params.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        assetTypeId: params.assetTypeId,
        name: `Asset ${params.tag}`,
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
        status: "ACTIVE",
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedAssetRow: insert failed");
  return row.id;
}

async function seedAssetType(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({ name: `AT ${slug}`, slug, definition: [] })
    .returning({ id: assetType.id });
  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

async function seedAsset(params: {
  unitId: number;
  customerId: number;
  assetTypeId: number;
  tag: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.unitId,
        customerId: params.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        assetTypeId: params.assetTypeId,
        name: `Instrumento ${params.tag}`,
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

describe("publicApiV2Router — real DB, API-key auth cut-line invariants", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("REQ-PAPI-001: GET /customers with no key → 401; with syntactically-valid unknown key → 401", async () => {
    await seedOrg({ orgId: "org-a" });

    const resNoKey = await publicApiV2Router.request("/customers");
    expect(resNoKey.status).toBe(401);
    const textNoKey = await resNoKey.text();
    expect(textNoKey).toContain("ausente");

    const { key: unknownKey } = createApiKeySecret();
    const resUnknown = await publicApiV2Router.request("/customers", {
      headers: { "x-api-key": unknownKey },
    });
    expect(resUnknown.status).toBe(401);
    const textUnknown = await resUnknown.text();
    expect(textUnknown).toContain("inválida");
  });

  it("REQ-PAPI-003: key without customers:read → 403; with scope → 200", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });

    const { rawKey: keyNoScope } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-no-scope",
      scopes: ["assets:read"],
    });

    const resNoScope = await publicApiV2Router.request("/customers", {
      headers: { "x-api-key": keyNoScope },
    });
    expect(resNoScope.status).toBe(403);
    const textNoScope = await resNoScope.text();
    expect(textNoScope).toContain("customers:read");

    const { rawKey: keyWithScope } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-with-scope",
      scopes: ["customers:read"],
    });

    const resWithScope = await publicApiV2Router.request("/customers", {
      headers: { "x-api-key": keyWithScope },
    });
    expect(resWithScope.status).toBe(200);
  });

  it("REQ-PAPI-004: GET /customers returns only org A customers — org B absent by name and id", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const orgB = await seedOrg({ orgId: "org-b" });

    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-a",
      scopes: ["customers:read"],
    });

    const idA1 = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Acme São Paulo",
    });
    const idA2 = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a2",
      name: "Acme Rio",
    });
    const idB1 = await seedCustomer({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b1",
      name: "Beta Industries",
    });

    const res = await publicApiV2Router.request("/customers?limit=100", {
      headers: { "x-api-key": rawKey },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const names = body.data.map((c: { name: string }) => c.name);
    const ids = body.data.map((c: { id: number }) => c.id);

    expect(names).toContain("Acme São Paulo");
    expect(names).toContain("Acme Rio");
    expect(ids).toContain(idA1);
    expect(ids).toContain(idA2);

    expect(names).not.toContain("Beta Industries");
    expect(ids).not.toContain(idB1);

    expect(body.data).toHaveLength(2);
  });

  it("REQ-PAPI-005: GET /customers/:id with org A key for org B customer → 404, no data leak", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const orgB = await seedOrg({ orgId: "org-b" });

    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-a",
      scopes: ["customers:read"],
    });

    const idB1 = await seedCustomer({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b1",
      name: "Secret Beta Customer",
    });

    const res = await publicApiV2Router.request(`/customers/${idB1}`, {
      headers: { "x-api-key": rawKey },
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain("Secret Beta Customer");
  });

  it("REQ-PAPI-006: key with revokedAt set → GET /customers → 401", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });

    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-revoked",
      scopes: ["customers:read"],
      revokedAt: new Date("2025-01-01T00:00:00.000Z"),
    });

    const res = await publicApiV2Router.request("/customers", {
      headers: { "x-api-key": rawKey },
    });

    expect(res.status).toBe(401);
    const text = await res.text();
    expect(text).toContain("inválida");
  });

  it("PUT /assets/:id ignores an integration-sent nextCalibrationDate and re-derives from the customer interval", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-assets",
      scopes: ["assets:write"],
    });
    const customerId = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Acme São Paulo",
    });
    const [type] = await db
      .insert(assetType)
      .values({ name: "Balança", slug: "balanca", definition: [] })
      .returning({ id: assetType.id });
    const [seeded] = await withStatusRepair((tx) =>
      tx
        .insert(asset)
        .values({
          unitId: orgA.unitId,
          customerId,
          labOrganizationId: orgA.orgId,
          assetTypeId: type!.id,
          name: "Balança 01",
          serialNumber: "SN-01",
          tag: "TAG-01",
          status: "ACTIVE",
          lastCalibrationDate: new Date("2025-06-01T00:00:00.000Z"),
          nextCalibrationDate: new Date("2026-06-01T00:00:00.000Z"),
          calibrationIntervalMonths: 12,
        })
        .returning({ id: asset.id }),
    );

    const res = await publicApiV2Router.request(`/assets/${seeded!.id}`, {
      method: "PUT",
      headers: { "x-api-key": rawKey, "content-type": "application/json" },
      body: JSON.stringify({
        lastCalibrationDate: "2026-06-01T00:00:00.000Z",
        nextCalibrationDate: "2031-01-01T00:00:00.000Z",
      }),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, seeded!.id))
      .limit(1);
    expect(row?.lastCalibrationDate?.toISOString()).toBe(
      "2026-06-01T00:00:00.000Z",
    );
    expect(row?.nextCalibrationDate?.toISOString()).toBe(
      "2027-06-01T00:00:00.000Z",
    );
  });

  it("REQ-SEC-TAG-002/003a: POST /assets with a tag already used in the SAME org → 409 asset_tag_conflict", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-a",
      scopes: ["assets:write"],
    });
    const customerId = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Acme",
    });
    const typeId = await seedAssetTypeRow("type-post-same-org");
    await seedAssetRow({
      unitId: orgA.unitId,
      customerId,
      assetTypeId: typeId,
      tag: "DUP-SAME-ORG",
    });

    const res = await publicApiV2Router.request("/assets", {
      method: "POST",
      headers: {
        "x-api-key": rawKey,
        "content-type": "application/json",
        "idempotency-key": "idem-post-same-org",
      },
      body: JSON.stringify({
        customerId,
        assetTypeId: typeId,
        name: "New One",
        serialNumber: "SN-NEW",
        tag: "DUP-SAME-ORG",
      }),
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("asset_tag_conflict");
  });

  it("REQ-SEC-TAG-002/003a: PUT /assets/:id changing to a tag already used in the SAME org → 409 asset_tag_conflict", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-a",
      scopes: ["assets:write"],
    });
    const customerId = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Acme",
    });
    const typeId = await seedAssetTypeRow("type-put-same-org");
    const editableId = await seedAssetRow({
      unitId: orgA.unitId,
      customerId,
      assetTypeId: typeId,
      tag: "PUT-T1",
    });
    await seedAssetRow({
      unitId: orgA.unitId,
      customerId,
      assetTypeId: typeId,
      tag: "PUT-T2",
    });

    const res = await publicApiV2Router.request(`/assets/${editableId}`, {
      method: "PUT",
      headers: { "x-api-key": rawKey, "content-type": "application/json" },
      body: JSON.stringify({ tag: "PUT-T2" }),
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("asset_tag_conflict");
  });

  it("REQ-SEC-TAG-001: POST /assets with a tag used ONLY by another org → 201 (both orgs hold the tag)", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const orgB = await seedOrg({ orgId: "org-b" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-a",
      scopes: ["assets:write"],
    });

    const customerB = await seedCustomer({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b1",
      name: "Beta",
    });
    const typeB = await seedAssetTypeRow("type-post-xorg-b");
    await seedAssetRow({
      unitId: orgB.unitId,
      customerId: customerB,
      assetTypeId: typeB,
      tag: "SHARED-POST",
    });

    const customerA = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Acme",
    });
    const typeA = await seedAssetTypeRow("type-post-xorg-a");

    const res = await publicApiV2Router.request("/assets", {
      method: "POST",
      headers: {
        "x-api-key": rawKey,
        "content-type": "application/json",
        "idempotency-key": "idem-post-xorg",
      },
      body: JSON.stringify({
        customerId: customerA,
        assetTypeId: typeA,
        name: "Org A Asset",
        serialNumber: "SN-A-XORG",
        tag: "SHARED-POST",
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.tag).toBe("SHARED-POST");
    expect(body.data.labOrganizationId).toBe(orgA.orgId);

    const holders = await db
      .select({ customerId: asset.customerId })
      .from(asset)
      .where(eq(asset.tag, "SHARED-POST"));
    expect(holders).toHaveLength(2);
    expect(holders.map((h) => h.customerId).sort()).toEqual(
      [customerA, customerB].sort(),
    );
  });

  it("REQ-SEC-TAG-001: PUT /assets/:id changing to a tag used ONLY by another org → 200 (per-org tag namespace)", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const orgB = await seedOrg({ orgId: "org-b" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-a",
      scopes: ["assets:write"],
    });

    const customerB = await seedCustomer({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b1",
      name: "Beta",
    });
    const typeB = await seedAssetTypeRow("type-put-xorg-b");
    await seedAssetRow({
      unitId: orgB.unitId,
      customerId: customerB,
      assetTypeId: typeB,
      tag: "SHARED-PUT",
    });

    const customerA = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-a1",
      name: "Acme",
    });
    const typeA = await seedAssetTypeRow("type-put-xorg-a");
    const editableId = await seedAssetRow({
      unitId: orgA.unitId,
      customerId: customerA,
      assetTypeId: typeA,
      tag: "ORG-A-PUT",
    });

    const res = await publicApiV2Router.request(`/assets/${editableId}`, {
      method: "PUT",
      headers: { "x-api-key": rawKey, "content-type": "application/json" },
      body: JSON.stringify({ tag: "SHARED-PUT" }),
    });

    expect(res.status).toBe(200);

    const [orgARow] = await db
      .select({ tag: asset.tag })
      .from(asset)
      .where(eq(asset.id, editableId))
      .limit(1);
    expect(orgARow?.tag).toBe("SHARED-PUT");
    const holders = await db
      .select({ id: asset.id })
      .from(asset)
      .where(eq(asset.tag, "SHARED-PUT"));
    expect(holders).toHaveLength(2);
  });

  it("REQ-CMP-AUD-010a: DELETE /customers/:id (public API) keeps each asset's audit trail (+ fresh 'delete' row) after the cascade", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-customers-write",
      scopes: ["customers:write"],
    });

    const customerId = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-aud-papi",
      name: "Cliente Auditável (API)",
    });

    const assetTypeId = await seedAssetType("balanca-aud-papi");
    const assetA = await seedAsset({
      unitId: orgA.unitId,
      customerId,
      assetTypeId,
      tag: "PAPI-AUD-A",
    });
    const assetB = await seedAsset({
      unitId: orgA.unitId,
      customerId,
      assetTypeId,
      tag: "PAPI-AUD-B",
    });

    await db.insert(assetAuditLog).values([
      {
        organizationId: organizationOf("asset", assetA),
        assetId: assetA,
        action: "create",
        changes: { asset: { old: null, new: { tag: "PAPI-AUD-A" } } },
        performedBy: orgA.userId,
      },
      {
        organizationId: organizationOf("asset", assetB),
        assetId: assetB,
        action: "create",
        changes: { asset: { old: null, new: { tag: "PAPI-AUD-B" } } },
        performedBy: orgA.userId,
      },
    ]);

    const res = await publicApiV2Router.request(`/customers/${customerId}`, {
      method: "DELETE",
      headers: {
        "x-api-key": rawKey,
        "idempotency-key": `del-customer-${customerId}`,
      },
    });
    expect(res.status).toBe(200);

    const remainingCustomer = await db
      .select()
      .from(customer)
      .where(eq(customer.id, customerId));
    expect(remainingCustomer).toHaveLength(0);
    const remainingAssets = await db
      .select()
      .from(asset)
      .where(inArray(asset.id, [assetA, assetB]));
    expect(remainingAssets).toHaveLength(0);

    for (const assetId of [assetA, assetB]) {
      const logs = await db
        .select()
        .from(assetAuditLog)
        .where(eq(assetAuditLog.assetId, assetId));
      const actions = logs.map((l) => l.action).toSorted();
      expect(actions).toEqual(["create", "delete"]);

      const deleteRow = logs.find((l) => l.action === "delete");
      expect(deleteRow?.performedBy).toBe(orgA.userId);
      expect(deleteRow?.performedAt).toBeInstanceOf(Date);
      expect(deleteRow?.changes).toMatchObject({
        asset: { old: { id: assetId }, new: null },
      });
    }
  });

  it("REQ-CMP-AUD-010a: DELETE /customers/:id (public API) cross-tenant — org A key on org B customer → 404, no asset audit rows written", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const orgB = await seedOrg({ orgId: "org-b" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-a-cross-delete",
      scopes: ["customers:write"],
    });

    const customerBId = await seedCustomer({
      labOrgId: orgB.orgId,
      clientOrgId: "client-b-papi",
      name: "Beta Industries (API)",
    });
    const assetTypeId = await seedAssetType("balanca-b-papi");
    const assetB = await seedAsset({
      unitId: orgB.unitId,
      customerId: customerBId,
      assetTypeId,
      tag: "PAPI-B-ASSET",
    });

    const res = await publicApiV2Router.request(`/customers/${customerBId}`, {
      method: "DELETE",
      headers: {
        "x-api-key": rawKey,
        "idempotency-key": `del-customer-cross-${customerBId}`,
      },
    });

    expect(res.status).toBe(404);

    const stillThereCustomer = await db
      .select()
      .from(customer)
      .where(eq(customer.id, customerBId));
    expect(stillThereCustomer).toHaveLength(1);
    const stillThereAsset = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetB));
    expect(stillThereAsset).toHaveLength(1);

    const logs = await db
      .select()
      .from(assetAuditLog)
      .where(eq(assetAuditLog.assetId, assetB));
    expect(logs).toHaveLength(0);
  });

  it("REQ-TENANT-PAPI-001 [HIGH RISK]: PATCH /jobs/:id assigning another org's user as technician → 400, job technician unchanged", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const orgB = await seedOrg({ orgId: "org-b" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-jobs-write",
      scopes: ["jobs:write"],
    });
    const { jobId: jobA } = await seedJobForOrg({
      orgId: orgA.orgId,
      unitId: orgA.unitId,
      createdBy: orgA.userId,
    });

    const res = await publicApiV2Router.request(`/jobs/${jobA}`, {
      method: "PATCH",
      headers: { "x-api-key": rawKey, "content-type": "application/json" },
      body: JSON.stringify({ technicianId: orgB.userId }),
    });

    expect(res.status).toBe(400);
    const [row] = await db
      .select({ technicianId: calibrationJob.technicianId })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, jobA));
    expect(row?.technicianId).toBeNull();
  });

  it("REQ-TENANT-PAPI-002: PATCH /jobs/:id assigning a same-org technician assigned to the job's unit → 200 and persisted", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-jobs-write",
      scopes: ["jobs:write"],
    });
    const { jobId: jobA } = await seedJobForOrg({
      orgId: orgA.orgId,
      unitId: orgA.unitId,
      createdBy: orgA.userId,
    });
    const tech = await seedExtraMember({
      orgId: orgA.orgId,
      userId: "tech-a",
      role: "technician",
      unitId: orgA.unitId,
      unitRole: "technician",
    });

    const res = await publicApiV2Router.request(`/jobs/${jobA}`, {
      method: "PATCH",
      headers: { "x-api-key": rawKey, "content-type": "application/json" },
      body: JSON.stringify({ technicianId: tech.userId }),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select({ technicianId: calibrationJob.technicianId })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, jobA));
    expect(row?.technicianId).toBe(tech.userId);
  });

  it("REQ-JOBCREATE-PAPI-001: POST /jobs naming a service that does not exist → 404 service_not_found (the domain error's own status and code), no job written", async () => {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-jobs-create",
      scopes: ["jobs:write"],
    });
    const customerId = await seedCustomer({
      labOrgId: orgA.orgId,
      clientOrgId: "client-jobcreate",
      name: "Acme",
    });
    const typeId = await seedAssetTypeRow("type-jobcreate");
    const assetId = await seedAssetRow({
      unitId: orgA.unitId,
      customerId,
      assetTypeId: typeId,
      tag: "JOBCREATE-1",
    });

    const res = await publicApiV2Router.request("/jobs", {
      method: "POST",
      headers: {
        "x-api-key": rawKey,
        "content-type": "application/json",
        "idempotency-key": "idem-job-missing-service",
      },
      body: JSON.stringify({ assetId, serviceId: 999999 }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("service_not_found");
    const jobs = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, orgA.orgId));
    expect(jobs).toHaveLength(0);
  });

  async function seedCancelableJob(status: JobStatus) {
    const orgA = await seedOrg({ orgId: "org-a" });
    const { rawKey } = await seedApiKey({
      orgId: orgA.orgId,
      userId: orgA.userId,
      keyId: "key-jobs-write",
      scopes: ["jobs:write"],
    });
    const { jobId } = await seedJobForOrg({
      orgId: orgA.orgId,
      unitId: orgA.unitId,
      createdBy: orgA.userId,
    });
    await setJobStatus(jobId, status);
    return { rawKey, jobId };
  }

  async function cancelJob(
    rawKey: string,
    jobId: number,
    idempotencyKey: string,
  ) {
    return publicApiV2Router.request(`/jobs/${jobId}`, {
      method: "DELETE",
      headers: {
        "x-api-key": rawKey,
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({ reason: "Cliente desistiu" }),
    });
  }

  async function jobState(jobId: number) {
    const [row] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, jobId));
    const audit = await db
      .select({ action: jobAuditLog.action })
      .from(jobAuditLog)
      .where(eq(jobAuditLog.jobId, jobId));
    return { status: row?.status, audit: audit.map((entry) => entry.action) };
  }

  it.each<JobStatus>(["DRAFT", "IN_PROGRESS", "REVIEW", "REJECTED"])(
    "REQ-JOBST-PAPI-001: DELETE /jobs/:id cancels a %s job → 200, CANCELED, one cancel audit row",
    async (status) => {
      const { rawKey, jobId } = await seedCancelableJob(status);

      const res = await cancelJob(rawKey, jobId, `cancel-ok-${status}`);

      expect(res.status).toBe(200);
      expect(await jobState(jobId)).toEqual({
        status: "CANCELED",
        audit: ["cancel"],
      });
    },
  );

  it.each<JobStatus>(["APPROVED", "GENERATING_PDF", "SUPERSEDED", "CANCELED"])(
    "REQ-JOBST-PAPI-002: DELETE /jobs/:id on a %s job → 409 job_not_cancelable, status unchanged, NO audit row",
    async (status) => {
      const { rawKey, jobId } = await seedCancelableJob(status);

      const res = await cancelJob(rawKey, jobId, `cancel-no-${status}`);

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({
        error: { code: "job_not_cancelable" },
      });
      expect(await jobState(jobId)).toEqual({ status, audit: [] });
    },
  );

  it("REQ-JOBST-PAPI-003: a job that is approved between the read and the write is not cancelled → 409 job_status_conflict, status unchanged, NO audit row", async () => {
    const { rawKey, jobId } = await seedCancelableJob("REVIEW");

    changeJobBeforeNextTransaction(jobId, { status: "GENERATING_PDF" });

    let res: Response;
    try {
      res = await cancelJob(rawKey, jobId, "cancel-race");
    } finally {
      vi.restoreAllMocks();
    }

    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: { code: "job_status_conflict" },
    });
    expect(await jobState(jobId)).toEqual({
      status: "GENERATING_PDF",
      audit: [],
    });
  });
});

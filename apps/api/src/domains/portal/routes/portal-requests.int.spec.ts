import { beforeEach, describe, expect, it } from "vitest";
import { organizationOf } from "../../../../test/integration/organization-of";
import { portalRequestsRouter } from "./portal-requests";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  calibrationRequest,
  calibrationRequestItem,
  organizationUnit,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  loginAsPortal,
  logoutPortal,
} from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedPortalContext,
  seedPortalCustomer,
  seedPortalGroup,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const LOCAL_ORIGIN = { origin: "http://localhost" };

async function ensureAssetType(): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({
      name: "Balança Digital",
      slug: "balanca-digital",
      definition: [],
    })
    .returning({ id: assetType.id });
  if (!row) throw new Error("ensureAssetType: insert failed");
  return row.id;
}

async function seedAsset(params: {
  labUnitId: number;
  customerId: number;
  assetTypeId: number;
  name: string;
  tag: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.labUnitId,
        customerId: params.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        assetTypeId: params.assetTypeId,
        name: params.name,
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
        status: "ACTIVE",
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

async function seedRequest(params: {
  labOrgId: string;
  labUnitId: number;
  customerId: number;
  clientOrgId: string;
  submittedBy: string;
  observations?: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationRequest)
      .values({
        organizationId: params.labOrgId,
        unitId: params.labUnitId,
        customerId: params.customerId,
        authOrganizationId: params.clientOrgId,
        submittedBy: params.submittedBy,
        status: "PENDING",
        observations: params.observations ?? null,
      })
      .returning({ id: calibrationRequest.id }),
  );
  if (!row) throw new Error("seedRequest: insert failed");
  return row.id;
}

describe("portalRequestsRouter — real DB + real portal middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-PR-001: list for customer-A returns only customer-A's requests (customer isolation)", async () => {
    const ctxA = await seedPortalContext({
      labOrgId: "portal-lab-1",
      clientOrgId: "portal-client-a",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const customerBId = await seedPortalCustomer({
      labOrgId: ctxA.labOrgId,
      clientOrgId: "portal-client-b",
      portalUserId: "portal-user-b",
      customerName: "Customer B",
    });

    const reqAId = await seedRequest({
      labOrgId: ctxA.labOrgId,
      labUnitId: ctxA.labUnitId,
      customerId: ctxA.customerId,
      clientOrgId: ctxA.clientOrgId,
      submittedBy: ctxA.portalUserId,
      observations: "Solicitação do cliente A",
    });

    const reqB1Id = await seedRequest({
      labOrgId: ctxA.labOrgId,
      labUnitId: ctxA.labUnitId,
      customerId: customerBId,
      clientOrgId: "portal-client-b",
      submittedBy: "portal-user-b",
      observations: "Solicitação do cliente B (1)",
    });
    const reqB2Id = await seedRequest({
      labOrgId: ctxA.labOrgId,
      labUnitId: ctxA.labUnitId,
      customerId: customerBId,
      clientOrgId: "portal-client-b",
      submittedBy: "portal-user-b",
      observations: "Solicitação do cliente B (2)",
    });

    loginAsPortal({
      userId: ctxA.portalUserId,
      organizationId: ctxA.clientOrgId,
    });
    const res = await portalRequestsRouter.request("/", {
      headers: LOCAL_ORIGIN,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.pagination.total).toBe(1);
    expect(body.data).toHaveLength(1);

    const returnedIds = body.data.map((r: { id: number }) => r.id);
    expect(returnedIds).toContain(reqAId);
    expect(returnedIds).not.toContain(reqB1Id);
    expect(returnedIds).not.toContain(reqB2Id);

    const returnedCustomers = body.data.map(
      (r: { customerName: string }) => r.customerName,
    );
    expect(returnedCustomers).toEqual(["Customer A"]);
  });

  it("REQ-PR-001: detail GET /:id cannot read another customer's request (cross-customer denied)", async () => {
    const ctxA = await seedPortalContext({
      labOrgId: "portal-lab-1",
      clientOrgId: "portal-client-a",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const customerBId = await seedPortalCustomer({
      labOrgId: ctxA.labOrgId,
      clientOrgId: "portal-client-b",
      portalUserId: "portal-user-b",
      customerName: "Customer B",
    });

    const reqBId = await seedRequest({
      labOrgId: ctxA.labOrgId,
      labUnitId: ctxA.labUnitId,
      customerId: customerBId,
      clientOrgId: "portal-client-b",
      submittedBy: "portal-user-b",
      observations: "Confidencial do cliente B",
    });

    loginAsPortal({
      userId: ctxA.portalUserId,
      organizationId: ctxA.clientOrgId,
    });
    const res = await portalRequestsRouter.request(`/${reqBId}`, {
      headers: LOCAL_ORIGIN,
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).not.toHaveProperty("observations");
    expect(JSON.stringify(body)).not.toContain("Confidencial do cliente B");
  });

  it("REQ-PR-002: create rejects an asset owned by another customer (cannot cross customer scope)", async () => {
    const assetTypeId = await ensureAssetType();

    const ctxA = await seedPortalContext({
      labOrgId: "portal-lab-1",
      clientOrgId: "portal-client-a",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const customerBId = await seedPortalCustomer({
      labOrgId: ctxA.labOrgId,
      clientOrgId: "portal-client-b",
      portalUserId: "portal-user-b",
      customerName: "Customer B",
    });

    const assetBId = await seedAsset({
      labUnitId: ctxA.labUnitId,
      customerId: customerBId,
      assetTypeId,
      name: "Balança B",
      tag: "EQ-B1",
    });

    loginAsPortal({
      userId: ctxA.portalUserId,
      organizationId: ctxA.clientOrgId,
    });
    const res = await portalRequestsRouter.request("/", {
      method: "POST",
      headers: { ...LOCAL_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ assetIds: [assetBId] }),
    });

    expect(res.status).toBe(400);
    const rows = await db
      .select({ id: calibrationRequest.id })
      .from(calibrationRequest);
    expect(rows).toHaveLength(0);
  });

  it("REQ-PR-002: create binds the new request to the session's own customer scope", async () => {
    const assetTypeId = await ensureAssetType();

    const ctxA = await seedPortalContext({
      labOrgId: "portal-lab-1",
      clientOrgId: "portal-client-a",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const customerBId = await seedPortalCustomer({
      labOrgId: ctxA.labOrgId,
      clientOrgId: "portal-client-b",
      portalUserId: "portal-user-b",
      customerName: "Customer B",
    });

    const assetAId = await seedAsset({
      labUnitId: ctxA.labUnitId,
      customerId: ctxA.customerId,
      assetTypeId,
      name: "Balança A",
      tag: "EQ-A1",
    });

    loginAsPortal({
      userId: ctxA.portalUserId,
      organizationId: ctxA.clientOrgId,
    });
    const res = await portalRequestsRouter.request("/", {
      method: "POST",
      headers: { ...LOCAL_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({
        assetIds: [assetAId],
        observations: "Round-trip A",
      }),
    });

    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.status).toBe("PENDING");

    const [persisted] = await db
      .select({
        customerId: calibrationRequest.customerId,
        organizationId: calibrationRequest.organizationId,
        authOrganizationId: calibrationRequest.authOrganizationId,
        submittedBy: calibrationRequest.submittedBy,
      })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, created.id))
      .limit(1);

    expect(persisted?.customerId).toBe(ctxA.customerId);
    expect(persisted?.customerId).not.toBe(customerBId);
    expect(persisted?.organizationId).toBe(ctxA.labOrgId);
    expect(persisted?.authOrganizationId).toBeNull();
    expect(persisted?.submittedBy).toBe(ctxA.portalUserId);

    const items = await db
      .select({ assetId: calibrationRequestItem.assetId })
      .from(calibrationRequestItem)
      .where(eq(calibrationRequestItem.requestId, created.id));
    expect(items.map((i) => i.assetId)).toEqual([assetAId]);
  });

  async function seedGroupFleet() {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({ clientOrgId: "portal-client-solo" });
    const group = await seedPortalGroup({
      labOrgId: ctx.labOrgId,
      branches: [{ name: "Norte" }, { name: "Sul" }],
    });
    const [north, south] = group.branches;
    const [secondUnit] = await withStatusRepair((tx) =>
      tx
        .insert(organizationUnit)
        .values({
          organizationId: ctx.labOrgId,
          name: "Filial",
          slug: "filial-batch",
          status: "ACTIVE",
        })
        .returning({ id: organizationUnit.id }),
    );
    const northCustomer = north?.customerId ?? 0;
    const southCustomer = south?.customerId ?? 0;
    const northMain = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: northCustomer,
      assetTypeId,
      name: "Norte matriz",
      tag: "EQ-N1",
    });
    const northFilial = await seedAsset({
      labUnitId: secondUnit?.id ?? 0,
      customerId: northCustomer,
      assetTypeId,
      name: "Norte filial",
      tag: "EQ-N2",
    });
    const southMain = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: southCustomer,
      assetTypeId,
      name: "Sul matriz",
      tag: "EQ-S1",
    });
    const outsiderId = await seedPortalCustomer({
      labOrgId: ctx.labOrgId,
      clientOrgId: "portal-client-outsider",
      portalUserId: "portal-user-outsider",
      customerName: "Outsider",
    });
    const outsiderAsset = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: outsiderId,
      assetTypeId,
      name: "Alheio",
      tag: "EQ-X1",
    });
    loginAsPortal({
      userId: group.groupUserId,
      organizationId: group.groupOrgId,
    });
    return {
      northCustomer,
      southCustomer,
      northMain,
      northFilial,
      southMain,
      outsiderAsset,
      unitIds: { main: ctx.labUnitId, filial: secondUnit?.id ?? 0 },
    };
  }

  function batch(assetIds: number[]) {
    return portalRequestsRouter.request("/batch", {
      method: "POST",
      headers: { ...LOCAL_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ assetIds, deliveryMethod: "dropoff" }),
    });
  }

  async function requestCount() {
    return (
      await db.select({ id: calibrationRequest.id }).from(calibrationRequest)
    ).length;
  }

  it("REQ-PR-004: a group batch is split into one request per (branch customer, lab unit), each carrying its branch's organization", async () => {
    const fleet = await seedGroupFleet();

    const res = await batch([
      fleet.northMain,
      fleet.northFilial,
      fleet.southMain,
    ]);

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.created).toHaveLength(3);
    const rows = await db
      .select({
        id: calibrationRequest.id,
        customerId: calibrationRequest.customerId,
        unitId: calibrationRequest.unitId,
        authOrganizationId: calibrationRequest.authOrganizationId,
        status: calibrationRequest.status,
      })
      .from(calibrationRequest);
    expect(
      rows.map((row) => `${row.customerId}:${row.unitId}`).toSorted(),
    ).toEqual(
      [
        `${fleet.northCustomer}:${fleet.unitIds.main}`,
        `${fleet.northCustomer}:${fleet.unitIds.filial}`,
        `${fleet.southCustomer}:${fleet.unitIds.main}`,
      ].toSorted(),
    );
    expect(new Set(rows.map((row) => row.status))).toEqual(
      new Set(["PENDING"]),
    );
    expect(
      rows.some((row) => row.authOrganizationId === "portal-group-org"),
    ).toBe(false);
    const items = await db
      .select({ assetId: calibrationRequestItem.assetId })
      .from(calibrationRequestItem);
    expect(items.map((item) => item.assetId).toSorted()).toEqual(
      [fleet.northMain, fleet.northFilial, fleet.southMain].toSorted(),
    );
  });

  it("REQ-PR-004: a batch with an asset outside the group is refused (400) and creates nothing", async () => {
    const fleet = await seedGroupFleet();

    const res = await batch([fleet.northMain, fleet.outsiderAsset]);

    expect(res.status).toBe(400);
    expect(await requestCount()).toBe(0);
  });

  it("REQ-PR-004: a batch is all-or-nothing when one asset already has an active request", async () => {
    const fleet = await seedGroupFleet();
    expect((await batch([fleet.northMain])).status).toBe(201);
    expect(await requestCount()).toBe(1);

    const res = await batch([fleet.northMain, fleet.southMain]);

    expect(res.status).toBe(400);
    expect(await requestCount()).toBe(1);
  });

  it("REQ-PR-003: unauthenticated portal list request -> 401", async () => {
    logoutPortal();
    const res = await portalRequestsRouter.request("/", {
      headers: LOCAL_ORIGIN,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-PR-003: unauthenticated portal create request -> 401", async () => {
    logoutPortal();
    const res = await portalRequestsRouter.request("/", {
      method: "POST",
      headers: { ...LOCAL_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ assetIds: [1] }),
    });
    expect(res.status).toBe(401);
  });

  it("returns the portal user's own request list with the expected shape", async () => {
    const assetTypeId = await ensureAssetType();

    const ctx = await seedPortalContext({
      labOrgId: "portal-lab-1",
      clientOrgId: "portal-client-a",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });

    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      name: "Balança A",
      tag: "EQ-A1",
    });

    const reqId = await seedRequest({
      labOrgId: ctx.labOrgId,
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      clientOrgId: ctx.clientOrgId,
      submittedBy: ctx.portalUserId,
      observations: "Minha solicitação",
    });
    await db.insert(calibrationRequestItem).values({
      organizationId: organizationOf("calibration_request", reqId),
      requestId: reqId,
      assetId,
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const res = await portalRequestsRouter.request("/", {
      headers: LOCAL_ORIGIN,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body).toHaveProperty("data");
    expect(body).toHaveProperty("pagination");
    expect(body.pagination.total).toBe(1);
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      id: reqId,
      status: "PENDING",
      observations: "Minha solicitação",
      customerName: "Customer A",
      itemCount: 1,
    });
  });
});

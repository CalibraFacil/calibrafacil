import { beforeEach, describe, expect, it } from "vitest";
import { organizationOf } from "../../../../test/integration/organization-of";
import { serviceOrdersRouter } from "./service-orders";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  customer,
  emailSuppression,
  organizationUnit,
  serviceOrder,
  serviceOrderEmailLog,
  serviceOrderEmailOutbox,
  serviceOrderEvaluation,
  serviceOrderEventLog,
  serviceOrderExecution,
  serviceOrderQuote,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedCustomer(params: {
  labOrganizationId: string;
  name?: string;
}): Promise<number> {
  const [row] = await db
    .insert(customer)
    .values({
      name: params.name ?? `Customer of ${params.labOrganizationId}`,
      labOrganizationId: params.labOrganizationId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedAssetType(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({ name: "Test Instrument", slug, definition: [] })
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

async function seedServiceOrder(params: {
  organizationId: string;
  unitId: number;
  customerId: number;
  assetId: number;
  openedByUserId: string;
  serviceOrderNumber?: string;
  status?: (typeof serviceOrder.$inferInsert)["status"];
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrder)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        customerId: params.customerId,
        assetId: params.assetId,
        openedByUserId: params.openedByUserId,
        serviceOrderNumber:
          params.serviceOrderNumber ??
          `OS-${params.organizationId}-${Date.now()}`,
        status: params.status ?? "awaiting_tech_evaluation",
        claimedDefect: "Test defect",
        intakeCondition: "Test condition",
        intakeType: "counter",
        deliveryMethod: "pickup_at_lab",
        priority: "normal",
        totalQuotedCents: 0,
        totalApprovedCents: 0,
        evaluationFeeCents: 0,
        evaluationFeeApplied: false,
        isExternalService: false,
      })
      .returning({ id: serviceOrder.id }),
  );
  if (!row) throw new Error("seedServiceOrder: insert failed");
  return row.id;
}

async function readServiceOrderStatus(orderId: number) {
  const [row] = await db
    .select({ status: serviceOrder.status })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, orderId));
  return row?.status;
}

describe("serviceOrdersRouter — real DB + real RBAC middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SO-001: GET / returns only the authenticated org's service orders — exact count, no cross-tenant leak", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-so-001");

    const custA = await seedCustomer({
      labOrganizationId: orgA.orgId,
      name: "Customer Alpha",
    });
    const custB = await seedCustomer({
      labOrganizationId: orgB.orgId,
      name: "Customer Beta",
    });

    const assetA = await seedAsset({
      unitId: orgA.unitId,
      customerId: custA,
      assetTypeId: typeId,
      tag: "TAG-A-001",
      name: "Asset Alpha",
    });
    const assetB = await seedAsset({
      unitId: orgB.unitId,
      customerId: custB,
      assetTypeId: typeId,
      tag: "TAG-B-001",
      name: "Asset Beta",
    });

    await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      assetId: assetA,
      openedByUserId: orgA.userId,
      serviceOrderNumber: "OS-A-0001",
    });
    await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      assetId: assetA,
      openedByUserId: orgA.userId,
      serviceOrderNumber: "OS-A-0002",
    });
    await seedServiceOrder({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      customerId: custB,
      assetId: assetB,
      openedByUserId: orgB.userId,
      serviceOrderNumber: "OS-B-0001",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await serviceOrdersRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.pagination.total).toBe(2);
    expect(body.data).toHaveLength(2);
    const customerNames = body.data.map(
      (so: { customerName: string }) => so.customerName,
    );
    expect(customerNames.every((n: string) => n === "Customer Alpha")).toBe(
      true,
    );
  });

  it("REQ-SO-002: GET /:id of another org's service order → 404, no data returned", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-so-002");
    const custB = await seedCustomer({
      labOrganizationId: orgB.orgId,
      name: "Secret Customer B",
    });
    const assetB = await seedAsset({
      unitId: orgB.unitId,
      customerId: custB,
      assetTypeId: typeId,
      tag: "TAG-B-002",
    });
    const orderBId = await seedServiceOrder({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      customerId: custB,
      assetId: assetB,
      openedByUserId: orgB.userId,
      serviceOrderNumber: "OS-B-002",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await serviceOrdersRouter.request(`/${orderBId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).not.toHaveProperty("customerName");
    expect(body).not.toHaveProperty("customerId");
    expect(body).not.toHaveProperty("data");
  });

  it("REQ-SO-003: POST /:id/cancel as member → 403 (service_order:cancel absent for member role)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const typeId = await seedAssetType("type-so-003");
    const cust = await seedCustomer({
      labOrganizationId: org.orgId,
    });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cust,
      assetTypeId: typeId,
      tag: "TAG-003",
    });
    const orderId = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      customerId: cust,
      assetId,
      openedByUserId: org.userId,
      serviceOrderNumber: "OS-003",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/cancel`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Should be blocked by RBAC" }),
    });

    expect(res.status).toBe(403);

    const [row] = await db
      .select({ status: serviceOrder.status })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, orderId));
    expect(row?.status).toBe("awaiting_tech_evaluation");
  });

  it("REQ-SO-004: POST /:id/cancel as admin → 200, service order persists as canceled, org-scoped", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-so-004");
    const cust = await seedCustomer({
      labOrganizationId: org.orgId,
    });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cust,
      assetTypeId: typeId,
      tag: "TAG-004",
    });
    const orderId = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      customerId: cust,
      assetId,
      openedByUserId: org.userId,
      serviceOrderNumber: "OS-004",
      status: "awaiting_tech_evaluation",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/cancel`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Client withdrew request" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("canceled");
    expect(body.data.cancelReason).toBe("Client withdrew request");
    expect(body.data.organizationId).toBe(org.orgId);

    const [row] = await db
      .select({
        status: serviceOrder.status,
        cancelReason: serviceOrder.cancelReason,
        organizationId: serviceOrder.organizationId,
      })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, orderId));
    expect(row?.status).toBe("canceled");
    expect(row?.cancelReason).toBe("Client withdrew request");
    expect(row?.organizationId).toBe(org.orgId);
  });

  it("REQ-SO-005: GET / with unit scope — service orders in another unit within the same org are excluded", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });

    const [unitB] = await withStatusRepair((tx) =>
      tx
        .insert(organizationUnit)
        .values({
          organizationId: orgA.orgId,
          name: "Unit B",
          slug: "unit-b",
          status: "ACTIVE",
          isDefault: false,
          createdBy: orgA.userId,
        })
        .returning({ id: organizationUnit.id }),
    );
    if (!unitB) throw new Error("unit-B insert failed");

    const typeId = await seedAssetType("type-so-005");
    const custA = await seedCustomer({
      labOrganizationId: orgA.orgId,
      name: "Customer A",
    });

    const assetUnitA = await seedAsset({
      unitId: orgA.unitId,
      customerId: custA,
      assetTypeId: typeId,
      tag: "TAG-005-A",
    });
    const assetUnitB = await seedAsset({
      unitId: unitB.id,
      customerId: custA,
      assetTypeId: typeId,
      tag: "TAG-005-B",
    });

    await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      assetId: assetUnitA,
      openedByUserId: orgA.userId,
      serviceOrderNumber: "OS-UNIT-A",
    });
    await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: unitB.id,
      customerId: custA,
      assetId: assetUnitB,
      openedByUserId: orgA.userId,
      serviceOrderNumber: "OS-UNIT-B",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await serviceOrdersRouter.request("/", {
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(orgA.unitId),
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.pagination.total).toBe(1);
    expect(body.data).toHaveLength(1);
    const numbers = body.data.map(
      (so: { serviceOrderNumber: string }) => so.serviceOrderNumber,
    );
    expect(numbers).toContain("OS-UNIT-A");
    expect(numbers).not.toContain("OS-UNIT-B");
  });

  it("REQ-SO-006: POST /:id/assign-technician as operator → 403 (service_order:assign_technician absent for operator role)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    const typeId = await seedAssetType("type-so-006");
    const cust = await seedCustomer({
      labOrganizationId: org.orgId,
    });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: cust,
      assetTypeId: typeId,
      tag: "TAG-006",
    });
    const orderId = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      customerId: cust,
      assetId,
      openedByUserId: org.userId,
      serviceOrderNumber: "OS-006",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/assign-technician`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ technicianId: org.userId }),
      },
    );

    expect(res.status).toBe(403);

    const [row] = await db
      .select({
        responsibleTechnicianId: serviceOrder.responsibleTechnicianId,
      })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, orderId));
    expect(row?.responsibleTechnicianId).toBeNull();
  });

  it("REQ-SO-007: POST / (create) as admin → 201, returned service order belongs to calling org", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-so-007");
    const custId = await seedCustomer({
      labOrganizationId: org.orgId,
      name: "Customer Create Test",
    });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: custId,
      assetTypeId: typeId,
      tag: "TAG-007",
      name: "Create Test Asset",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        customerId: custId,
        assetId,
        intakeType: "counter",
        priority: "normal",
        claimedDefect: "Equipment not turning on",
        intakeCondition: "Physical damage on casing",
        deliveryMethod: "pickup_at_lab",
        evaluationFeeCents: 0,
      }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data).toBeDefined();
    expect(body.data.organizationId).toBe(org.orgId);
    expect(body.data.unitId).toBe(org.unitId);
    expect(body.data.customerId).toBe(custId);
    expect(body.data.assetId).toBe(assetId);

    const [row] = await db
      .select({ organizationId: serviceOrder.organizationId })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, body.data.id));
    expect(row?.organizationId).toBe(org.orgId);
  });

  it("REQ-SO-009: a second order for an instrument still in an open order → 409; after delivery a new one opens", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType("type-so-009");
    const custId = await seedCustomer({
      labOrganizationId: org.orgId,
      name: "Customer Open Order",
    });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: custId,
      assetTypeId: typeId,
      tag: "TAG-009",
      name: "Open Order Asset",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const open = () =>
      serviceOrdersRouter.request("/", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          customerId: custId,
          assetId,
          claimedDefect: "Não liga",
          intakeCondition: "Sem avarias",
        }),
      });

    const first = await open();
    expect(first.status).toBe(201);
    const firstOrder = (await first.json()).data;

    const second = await open();
    expect(second.status).toBe(409);
    const refused = await second.json();
    expect(refused.code).toBe("service_order_open_for_asset");
    expect(refused.error).toContain(firstOrder.serviceOrderNumber);
    const orders = await db
      .select({ id: serviceOrder.id })
      .from(serviceOrder)
      .where(eq(serviceOrder.assetId, assetId));
    expect(orders).toHaveLength(1);

    await withStatusRepair((tx) =>
      tx
        .update(serviceOrder)
        .set({ status: "delivered" })
        .where(eq(serviceOrder.id, firstOrder.id)),
    );
    expect((await open()).status).toBe(201);
  });

  it("REQ-SO-008: unauthenticated request → 401", async () => {
    logout();
    const res = await serviceOrdersRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });
});

describe("serviceOrdersRouter — state-machine transition enforcement (real graph)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  async function setupOrderAt(
    status: (typeof serviceOrder.$inferInsert)["status"],
    tag: string,
  ) {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedAssetType(`type-${tag}`);
    const custId = await seedCustomer({
      labOrganizationId: org.orgId,
    });
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: custId,
      assetTypeId: typeId,
      tag: `TAG-${tag}`,
    });
    const orderId = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      customerId: custId,
      assetId,
      openedByUserId: org.userId,
      serviceOrderNumber: `OS-${tag}`,
      status,
    });
    return { org, orderId };
  }

  it("REQ-TST-SO-003: POST /:id/execution/start from a status that cannot reach repair_in_progress → 400, status unchanged", async () => {
    const { org, orderId } = await setupOrderAt("opened", "tst-start-bad");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/execution/start`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ notes: "should be blocked" }),
      },
    );

    expect(res.status).toBe(400);
    expect(await readServiceOrderStatus(orderId)).toBe("opened");
  });

  it("REQ-TST-SO-003: POST /:id/execution/start from quote_approved (a permitted edge) → 200, status becomes repair_in_progress", async () => {
    const { org, orderId } = await setupOrderAt(
      "quote_approved",
      "tst-start-ok",
    );

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/execution/start`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ notes: "repair begins" }),
      },
    );

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("repair_in_progress");
  });

  it("REQ-TST-SO-003: POST /:id/execution/finish from a status that cannot reach awaiting_final_review → 400, status unchanged", async () => {
    const { org, orderId } = await setupOrderAt("delivered", "tst-finish-bad");
    await db.insert(serviceOrderExecution).values({
      organizationId: organizationOf("service_order", orderId),
      serviceOrderId: orderId,
      startedByUserId: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/execution/finish`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          servicePerformed: "done",
          result: "repaired",
          calibrationRequiredAfterRepair: false,
        }),
      },
    );

    expect(res.status).toBe(400);
    expect(await readServiceOrderStatus(orderId)).toBe("delivered");
  });

  it("REQ-TST-SO-003: POST /:id/execution/finish from repair_in_progress (permitted edge) → 200, status becomes awaiting_final_review", async () => {
    const { org, orderId } = await setupOrderAt(
      "repair_in_progress",
      "tst-finish-ok",
    );
    await db.insert(serviceOrderExecution).values({
      organizationId: organizationOf("service_order", orderId),
      serviceOrderId: orderId,
      startedByUserId: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/execution/finish`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          servicePerformed: "done",
          result: "repaired",
          calibrationRequiredAfterRepair: false,
        }),
      },
    );

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("awaiting_final_review");
  });

  it("REQ-TST-SO-001/002: PATCH /:id with a graph-forbidden status (opened → closed) → 400, status unchanged (real guard)", async () => {
    const { org, orderId } = await setupOrderAt("opened", "tst-patch-bad");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ status: "closed" }),
    });

    expect(res.status).toBe(400);
    expect(await readServiceOrderStatus(orderId)).toBe("opened");
  });

  it("REQ-TST-SO-002: PATCH /:id with a permitted status edge (opened → awaiting_tech_evaluation) → 200 (real guard)", async () => {
    const { org, orderId } = await setupOrderAt("opened", "tst-patch-ok");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ status: "awaiting_tech_evaluation" }),
    });

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe(
      "awaiting_tech_evaluation",
    );
  });

  it("REQ-TST-SO-004: POST /:id/deliver from under_evaluation → 400, status unchanged", async () => {
    const { org, orderId } = await setupOrderAt(
      "under_evaluation",
      "tst-deliver-bad",
    );

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/deliver`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        deliveryMethod: "pickup_at_lab",
        deliveredToName: "Cliente",
      }),
    });

    expect(res.status).toBe(400);
    expect(await readServiceOrderStatus(orderId)).toBe("under_evaluation");
  });

  it("REQ-TST-SO-004: POST /:id/deliver from ready_for_pickup (permitted edge) → 200, status becomes delivered", async () => {
    const { org, orderId } = await setupOrderAt(
      "ready_for_pickup",
      "tst-deliver-ok",
    );

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/deliver`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        deliveryMethod: "pickup_at_lab",
        deliveredToName: "Cliente",
      }),
    });

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("delivered");
  });

  it("REQ-TST-SO-004: POST /:id/close from opened → 400, status unchanged", async () => {
    const { org, orderId } = await setupOrderAt("opened", "tst-close-bad");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ closingReason: "completed_repaired" }),
    });

    expect(res.status).toBe(400);
    expect(await readServiceOrderStatus(orderId)).toBe("opened");
  });

  it("REQ-TST-SO-004: POST /:id/close from delivered (permitted edge) → 200, status becomes closed", async () => {
    const { org, orderId } = await setupOrderAt("delivered", "tst-close-ok");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ closingReason: "completed_repaired" }),
    });

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("closed");
  });

  it("REQ-TST-SO-004: POST /:id/cancel from delivered → 400, status unchanged (cancel is not an escape hatch from a finished OS)", async () => {
    const { org, orderId } = await setupOrderAt("delivered", "tst-cancel-bad");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/cancel`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "desistencia" }),
    });

    expect(res.status).toBe(400);
    expect(await readServiceOrderStatus(orderId)).toBe("delivered");
  });

  it("REQ-TST-SO-004: POST /:id/quotes on a closed OS → 409, no quote created", async () => {
    const { org, orderId } = await setupOrderAt("closed", "tst-quote-final");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/quotes`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        items: [
          {
            type: "service",
            description: "Servico",
            quantity: 1,
            unit: "un",
            unitPriceCents: 1000,
          },
        ],
      }),
    });

    expect(res.status).toBe(409);
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(serviceOrderQuote)
      .where(eq(serviceOrderQuote.serviceOrderId, orderId));
    if (!row) throw new Error("expected row");
    expect(row.count).toBe(0);
  });

  async function seedEvaluation(orderId: number, technicianId: string) {
    const [row] = await db
      .insert(serviceOrderEvaluation)
      .values({
        organizationId: organizationOf("service_order", orderId),
        serviceOrderId: orderId,
        technicianId,
        diagnosis: "Diagnóstico original",
        recommendedAction: "repair",
        requiresQuote: true,
        requiresClientApproval: true,
        calibrationRecommended: false,
        photos: [],
      })
      .returning({ id: serviceOrderEvaluation.id });
    if (!row) throw new Error("seedEvaluation: insert failed");
    return row.id;
  }

  async function seedQuote(
    orderId: number,
    status: (typeof serviceOrderQuote.$inferInsert)["status"],
    createdByUserId: string,
  ) {
    await withStatusRepair((tx) =>
      tx.insert(serviceOrderQuote).values({
        organizationId: organizationOf("service_order", orderId),
        serviceOrderId: orderId,
        quoteNumber: `ORC-${orderId}-1`,
        version: 1,
        status,
        totalCents: 10000,
        createdByUserId,
      }),
    );
  }

  it("REQ-TST-SO-005: PATCH evaluation with only draft quotes → 200, no motivo needed", async () => {
    const { org, orderId } = await setupOrderAt(
      "under_evaluation",
      "tst-eval-draft",
    );
    const evaluationId = await seedEvaluation(orderId, org.userId);
    await seedQuote(orderId, "draft", org.userId);

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/evaluations/${evaluationId}`,
      {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ diagnosis: "Diagnóstico corrigido" }),
      },
    );

    expect(res.status).toBe(200);
  });

  it("REQ-TST-SO-005: PATCH evaluation after a quote was sent, with no motivo → 409, row unchanged", async () => {
    const { org, orderId } = await setupOrderAt(
      "awaiting_quote_approval",
      "tst-eval-locked",
    );
    const evaluationId = await seedEvaluation(orderId, org.userId);
    await seedQuote(orderId, "sent", org.userId);

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/evaluations/${evaluationId}`,
      {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({ diagnosis: "Alteracao silenciosa" }),
      },
    );

    expect(res.status).toBe(409);
    const [row] = await db
      .select({ diagnosis: serviceOrderEvaluation.diagnosis })
      .from(serviceOrderEvaluation)
      .where(eq(serviceOrderEvaluation.id, evaluationId));
    if (!row) throw new Error("expected row");
    expect(row.diagnosis).toBe("Diagnóstico original");
  });

  it("REQ-TST-SO-005: PATCH evaluation after a quote was sent, WITH a motivo → 200, reason recorded in the event log", async () => {
    const { org, orderId } = await setupOrderAt(
      "awaiting_quote_approval",
      "tst-eval-revised",
    );
    const evaluationId = await seedEvaluation(orderId, org.userId);
    await seedQuote(orderId, "approved", org.userId);

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/evaluations/${evaluationId}`,
      {
        method: "PATCH",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          diagnosis: "Diagnóstico revisado",
          revisionReason: "Novo teste na bancada",
        }),
      },
    );

    expect(res.status).toBe(200);

    const [row] = await db
      .select({ diagnosis: serviceOrderEvaluation.diagnosis })
      .from(serviceOrderEvaluation)
      .where(eq(serviceOrderEvaluation.id, evaluationId));
    if (!row) throw new Error("expected row");
    expect(row.diagnosis).toBe("Diagnóstico revisado");

    const events = await db
      .select({
        eventType: serviceOrderEventLog.eventType,
        metadata: serviceOrderEventLog.metadata,
        oldValue: serviceOrderEventLog.oldValue,
      })
      .from(serviceOrderEventLog)
      .where(eq(serviceOrderEventLog.serviceOrderId, orderId));

    const revision = events.find(
      (event) => event.eventType === "service_order.evaluation_updated",
    );
    expect(revision).toBeTruthy();
    expect(revision?.metadata).toMatchObject({
      locked: true,
      revisionReason: "Novo teste na bancada",
    });
    expect(revision?.oldValue).toMatchObject({
      diagnosis: "Diagnóstico original",
    });
  });

  it("REQ-TST-SO-006: approving a quote while repair_in_progress leaves the status alone but records the approved total", async () => {
    const { org, orderId } = await setupOrderAt(
      "repair_in_progress",
      "tst-requote",
    );
    const [quoteRow] = await withStatusRepair((tx) =>
      tx
        .insert(serviceOrderQuote)
        .values({
          organizationId: organizationOf("service_order", orderId),
          serviceOrderId: orderId,
          quoteNumber: `ORC-${orderId}-2`,
          version: 2,
          status: "sent",
          totalCents: 45000,
          createdByUserId: org.userId,
        })
        .returning({ id: serviceOrderQuote.id }),
    );
    if (!quoteRow) throw new Error("quote insert failed");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/quotes/${quoteRow.id}/approve-manually`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          approvedByName: "Cliente Teste",
          manualApprovalEvidenceType: "phone",
          manualApprovalEvidenceText: "Cliente autorizou por telefone",
        }),
      },
    );

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("repair_in_progress");

    const [order] = await db
      .select({ totalApprovedCents: serviceOrder.totalApprovedCents })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, orderId));
    if (!order) throw new Error("expected order");
    expect(order.totalApprovedCents).toBe(45000);
  });

  it("REQ-TST-SO-006: approving a quote from awaiting_quote_approval still advances to quote_approved", async () => {
    const { org, orderId } = await setupOrderAt(
      "awaiting_quote_approval",
      "tst-requote-normal",
    );
    const [quoteRow] = await withStatusRepair((tx) =>
      tx
        .insert(serviceOrderQuote)
        .values({
          organizationId: organizationOf("service_order", orderId),
          serviceOrderId: orderId,
          quoteNumber: `ORC-${orderId}-1`,
          version: 1,
          status: "sent",
          totalCents: 12000,
          createdByUserId: org.userId,
        })
        .returning({ id: serviceOrderQuote.id }),
    );
    if (!quoteRow) throw new Error("quote insert failed");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/quotes/${quoteRow.id}/approve-manually`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          approvedByName: "Cliente Teste",
          manualApprovalEvidenceType: "phone",
          manualApprovalEvidenceText: "Cliente autorizou por telefone",
        }),
      },
    );

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("quote_approved");
  });

  it("REQ-TST-SO-007: close then reopen returns the order to its pre-close status", async () => {
    const { org, orderId } = await setupOrderAt("delivered", "tst-reopen-back");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const closeRes = await serviceOrdersRouter.request(`/${orderId}/close`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ closingReason: "completed_repaired" }),
    });
    expect(closeRes.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("closed");

    const reopenRes = await serviceOrdersRouter.request(`/${orderId}/reopen`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Encerrada por engano" }),
    });
    expect(reopenRes.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe("delivered");

    const events = await db
      .select({
        eventType: serviceOrderEventLog.eventType,
        newValue: serviceOrderEventLog.newValue,
      })
      .from(serviceOrderEventLog)
      .where(eq(serviceOrderEventLog.serviceOrderId, orderId));
    const reopened = events.find(
      (event) => event.eventType === "service_order.reopened",
    );
    expect(reopened?.newValue).toMatchObject({ status: "delivered" });
  });

  it("REQ-TST-SO-007: reopening an order that was never closed → 409, status unchanged", async () => {
    const { org, orderId } = await setupOrderAt(
      "repair_in_progress",
      "tst-reopen-open",
    );

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/reopen`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Não deveria funcionar" }),
    });

    expect(res.status).toBe(409);
    expect(await readServiceOrderStatus(orderId)).toBe("repair_in_progress");
  });

  it("REQ-TST-SO-007: an order closed without a recorded prior status falls back to awaiting_tech_evaluation", async () => {
    const { org, orderId } = await setupOrderAt("closed", "tst-reopen-legacy");

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(`/${orderId}/reopen`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Sem histórico anterior" }),
    });

    expect(res.status).toBe(200);
    expect(await readServiceOrderStatus(orderId)).toBe(
      "awaiting_tech_evaluation",
    );
  });

  it("REQ-SO-COMM-001: GET /:id/communications merges ledger + outbox with derived statuses, as a plain member", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const typeId = await seedAssetType("type-so-comm-001");
    const custId = await seedCustomer({
      labOrganizationId: org.orgId,
    });
    await db
      .update(customer)
      .set({ email: "cliente@exemplo.com.br" })
      .where(eq(customer.id, custId));
    const assetId = await seedAsset({
      unitId: org.unitId,
      customerId: custId,
      assetTypeId: typeId,
      tag: "TAG-COMM-001",
    });
    const orderId = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      customerId: custId,
      assetId,
      openedByUserId: org.userId,
      serviceOrderNumber: "OS-COMM-001",
    });

    await db.insert(serviceOrderEmailLog).values({
      organizationId: organizationOf("service_order", orderId),
      serviceOrderId: orderId,
      eventKey: "status_email:ready_for_pickup",
      recipientEmail: "cliente@exemplo.com.br",
      sentAt: new Date("2026-07-01T10:05:00Z"),
    });
    await db.insert(serviceOrderEmailOutbox).values([
      {
        organizationId: org.orgId,
        serviceOrderId: orderId,
        eventKey: "status_email:ready_for_pickup",
        targetStatus: "ready_for_pickup",
        payload: {},
        createdAt: new Date("2026-07-01T10:00:00Z"),
        processedAt: new Date("2026-07-01T10:05:00Z"),
      },
      {
        organizationId: org.orgId,
        serviceOrderId: orderId,
        eventKey: "status_email:delivered",
        targetStatus: "delivered",
        payload: {},
        createdAt: new Date("2026-07-02T09:00:00Z"),
      },
      {
        organizationId: org.orgId,
        serviceOrderId: orderId,
        eventKey: "status_email:closed",
        targetStatus: "closed",
        payload: {},
        attempts: 3,
        lastError: "Send did not complete — released for retry",
        createdAt: new Date("2026-07-03T09:00:00Z"),
        deadLetterAt: new Date("2026-07-03T11:00:00Z"),
      },
      {
        organizationId: org.orgId,
        serviceOrderId: orderId,
        eventKey: "status_email:canceled",
        targetStatus: "canceled",
        payload: {},
        createdAt: new Date("2026-07-04T09:00:00Z"),
        processedAt: new Date("2026-07-04T09:30:00Z"),
      },
    ]);
    await db.insert(emailSuppression).values({
      email: "cliente@exemplo.com.br",
      scope: "all",
      reason: "hard_bounce",
      source: "resend_webhook",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderId}/communications`,
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(4);

    const byKey = new Map(
      body.data.map((entry: { eventKey: string }) => [entry.eventKey, entry]),
    );
    expect(byKey.get("status_email:ready_for_pickup")).toMatchObject({
      channel: "email",
      status: "sent",
      recipientEmail: "cliente@exemplo.com.br",
      recipientSuppressed: true,
      sentAt: "2026-07-01T10:05:00.000Z",
    });
    expect(byKey.get("status_email:delivered")).toMatchObject({
      status: "queued",
      recipientEmail: "cliente@exemplo.com.br",
      attempts: 0,
    });
    expect(byKey.get("status_email:closed")).toMatchObject({
      status: "failed",
      attempts: 3,
    });
    expect(byKey.get("status_email:canceled")).toMatchObject({
      status: "skipped",
      recipientEmail: null,
    });

    expect(
      body.data.map((entry: { eventKey: string }) => entry.eventKey),
    ).toEqual([
      "status_email:canceled",
      "status_email:closed",
      "status_email:delivered",
      "status_email:ready_for_pickup",
    ]);
  });

  it("REQ-SO-COMM-002: cross-tenant GET /:id/communications → 404, no data leak", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    const typeId = await seedAssetType("type-so-comm-002");
    const custB = await seedCustomer({
      labOrganizationId: orgB.orgId,
    });
    const assetB = await seedAsset({
      unitId: orgB.unitId,
      customerId: custB,
      assetTypeId: typeId,
      tag: "TAG-COMM-002",
    });
    const orderBId = await seedServiceOrder({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      customerId: custB,
      assetId: assetB,
      openedByUserId: orgB.userId,
      serviceOrderNumber: "OS-COMM-B-002",
    });
    await db.insert(serviceOrderEmailLog).values({
      organizationId: organizationOf("service_order", orderBId),
      serviceOrderId: orderBId,
      eventKey: "nova_os",
      recipientEmail: "segredo@exemplo.com.br",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await serviceOrdersRouter.request(
      `/${orderBId}/communications`,
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).not.toHaveProperty("data");
    expect(JSON.stringify(body)).not.toContain("segredo@exemplo.com.br");
  });
});
